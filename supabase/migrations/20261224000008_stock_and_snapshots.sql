-- Migration 008: Draft Stock, Immutable Publication Snapshots & Concurrency-Safe Publish RPC (AUD-DB-01, AUD-DB-02)

CREATE TABLE public.stock_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  pharmacy_medicine_id uuid NOT NULL UNIQUE,
  availability_status public.availability_status NOT NULL DEFAULT 'in_stock',
  quantity_optional integer CHECK (quantity_optional IS NULL OR quantity_optional >= 0),
  updated_by uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- AUD-DB-03: Composite FK guarantees stock row links only to same pharmacy's medicine
  CONSTRAINT fk_stock_records_medicine_same_pharmacy
    FOREIGN KEY (pharmacy_id, pharmacy_medicine_id)
    REFERENCES public.pharmacy_medicines(pharmacy_id, id)
    ON DELETE RESTRICT
);

CREATE TRIGGER trg_stock_records_updated_at
  BEFORE UPDATE ON public.stock_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.stock_publication_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  published_by uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  published_at timestamptz NOT NULL DEFAULT now(),
  item_count integer NOT NULL CHECK (item_count >= 0),
  is_current boolean NOT NULL DEFAULT true,
  UNIQUE (pharmacy_id, id)
);

-- AUD-DB-02: At most ONE current snapshot per pharmacy
CREATE UNIQUE INDEX uq_stock_snapshot_current_per_pharmacy
  ON public.stock_publication_snapshots (pharmacy_id)
  WHERE is_current = true;

CREATE INDEX idx_stock_snapshots_pharmacy_published_at
  ON public.stock_publication_snapshots (pharmacy_id, published_at DESC);

CREATE TABLE public.stock_snapshot_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL,
  snapshot_id uuid NOT NULL,
  pharmacy_medicine_id uuid NOT NULL,
  availability_status public.availability_status NOT NULL,
  quantity_optional integer CHECK (quantity_optional IS NULL OR quantity_optional >= 0),
  -- AUD-DB-01: Prevent duplicate medicine rows in one snapshot
  UNIQUE (snapshot_id, pharmacy_medicine_id),
  -- AUD-DB-01 & AUD-DB-03: Composite FKs enforce pharmacy consistency across snapshot & medicine
  CONSTRAINT fk_snapshot_items_snapshot_same_pharmacy
    FOREIGN KEY (pharmacy_id, snapshot_id)
    REFERENCES public.stock_publication_snapshots(pharmacy_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_snapshot_items_medicine_same_pharmacy
    FOREIGN KEY (pharmacy_id, pharmacy_medicine_id)
    REFERENCES public.pharmacy_medicines(pharmacy_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX idx_stock_snapshot_items_pharmacy_snapshot
  ON public.stock_snapshot_items (pharmacy_id, snapshot_id);

-- Concurrency-safe atomic publish RPC with transactional audit log (AUD-DB-02, SQL-AUD-04)
CREATE OR REPLACE FUNCTION public.publish_stock_snapshot(p_pharmacy_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_pharmacy_status public.pharmacy_status;
  v_member_role public.pharmacy_member_role;
  v_snapshot_id uuid;
  v_item_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthenticated';
  END IF;

  SELECT pm.member_role INTO v_member_role
  FROM public.pharmacy_memberships pm
  JOIN public.user_profiles up ON up.id = pm.user_id
  WHERE pm.pharmacy_id = p_pharmacy_id
    AND pm.user_id = auth.uid()
    AND pm.is_active = true
    AND pm.effective_to IS NULL
    AND up.status = 'active'
    AND pm.member_role = ANY(ARRAY['owner','admin','staff']::public.pharmacy_member_role[]);

  IF v_member_role IS NULL THEN
    RAISE EXCEPTION 'Forbidden: not an active member of pharmacy %', p_pharmacy_id;
  END IF;

  -- Lock pharmacy row to serialize concurrent publish requests
  SELECT status INTO v_pharmacy_status
  FROM public.pharmacies
  WHERE id = p_pharmacy_id
  FOR UPDATE;

  IF v_pharmacy_status IS NULL THEN
    RAISE EXCEPTION 'Pharmacy not found';
  END IF;

  IF v_pharmacy_status <> 'approved_active'::public.pharmacy_status THEN
    RAISE EXCEPTION 'Pharmacy must be approved_active to publish stock (current: %)', v_pharmacy_status;
  END IF;

  UPDATE public.stock_publication_snapshots
  SET is_current = false
  WHERE pharmacy_id = p_pharmacy_id
    AND is_current = true;

  SELECT count(*)::integer INTO v_item_count
  FROM public.stock_records sr
  JOIN public.pharmacy_medicines pm
    ON pm.pharmacy_id = sr.pharmacy_id AND pm.id = sr.pharmacy_medicine_id
  WHERE sr.pharmacy_id = p_pharmacy_id
    AND pm.is_active = true;

  INSERT INTO public.stock_publication_snapshots (pharmacy_id, published_by, item_count, is_current)
  VALUES (p_pharmacy_id, auth.uid(), v_item_count, true)
  RETURNING id INTO v_snapshot_id;

  INSERT INTO public.stock_snapshot_items (
    pharmacy_id,
    snapshot_id,
    pharmacy_medicine_id,
    availability_status,
    quantity_optional
  )
  SELECT
    sr.pharmacy_id,
    v_snapshot_id,
    sr.pharmacy_medicine_id,
    sr.availability_status,
    sr.quantity_optional
  FROM public.stock_records sr
  JOIN public.pharmacy_medicines pm
    ON pm.pharmacy_id = sr.pharmacy_id AND pm.id = sr.pharmacy_medicine_id
  WHERE sr.pharmacy_id = p_pharmacy_id
    AND pm.is_active = true;

  UPDATE public.pharmacies
  SET last_stock_published_at = now()
  WHERE id = p_pharmacy_id;

  -- SQL-AUD-04: Atomic audit event inside the same transaction
  INSERT INTO public.audit_logs (
    actor_user_id,
    actor_role,
    pharmacy_id,
    action,
    entity_type,
    entity_id,
    summary
  )
  VALUES (
    auth.uid(),
    v_member_role::text,
    p_pharmacy_id,
    'stock.published',
    'stock_publication_snapshot',
    v_snapshot_id,
    jsonb_build_object('item_count', v_item_count)
  );

  RETURN v_snapshot_id;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_stock_snapshot(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_stock_snapshot(uuid) TO authenticated;

-- RLS
ALTER TABLE public.stock_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_publication_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_snapshot_items ENABLE ROW LEVEL SECURITY;

-- Draft stock: strictly private to own pharmacy & reviewers/admins (0 anon access)
REVOKE ALL ON public.stock_records FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.stock_records TO authenticated;

CREATE POLICY stock_records_select_member_or_admin
  ON public.stock_records FOR SELECT
  TO authenticated
  USING (app_internal.is_pharmacy_member(pharmacy_id) OR app_internal.is_reviewer_or_admin());

CREATE POLICY stock_records_insert_member
  ON public.stock_records FOR INSERT
  TO authenticated
  WITH CHECK (
    app_internal.is_pharmacy_member(pharmacy_id)
    AND updated_by = auth.uid()
  );

CREATE POLICY stock_records_update_member
  ON public.stock_records FOR UPDATE
  TO authenticated
  USING (app_internal.is_pharmacy_member(pharmacy_id))
  WITH CHECK (
    app_internal.is_pharmacy_member(pharmacy_id)
    AND updated_by = auth.uid()
  );

-- AUD-2B-02: Zero direct anon SELECT on base snapshot tables (served via curated public views in 010)
REVOKE ALL ON public.stock_publication_snapshots FROM anon, authenticated;
GRANT SELECT ON public.stock_publication_snapshots TO authenticated;

CREATE POLICY snapshots_select_member_or_admin
  ON public.stock_publication_snapshots FOR SELECT
  TO authenticated
  USING (app_internal.is_pharmacy_member(pharmacy_id) OR app_internal.is_reviewer_or_admin());

REVOKE ALL ON public.stock_snapshot_items FROM anon, authenticated;
GRANT SELECT ON public.stock_snapshot_items TO authenticated;

CREATE POLICY snapshot_items_select_member_or_admin
  ON public.stock_snapshot_items FOR SELECT
  TO authenticated
  USING (app_internal.is_pharmacy_member(pharmacy_id) OR app_internal.is_reviewer_or_admin());
