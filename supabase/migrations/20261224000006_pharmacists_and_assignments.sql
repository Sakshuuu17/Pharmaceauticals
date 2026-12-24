-- Migration 006: Pharmacist Registry (Admin-Only) & Tenant-Owned Pharmacist Assignments (AUD-DB-04)

CREATE TABLE public.pharmacist_registry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  normalized_uppc_no text NOT NULL UNIQUE,
  registry_status text NOT NULL DEFAULT 'unverified' CHECK (registry_status IN ('unverified', 'verified', 'flagged')),
  last_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.pharmacy_pharmacist_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  registry_id uuid REFERENCES public.pharmacist_registry(id) ON DELETE RESTRICT,
  full_name text NOT NULL,
  qualification text NOT NULL,
  uppc_registration_no text NOT NULL,
  registration_valid_until date,
  assignment_role public.assignment_role NOT NULL DEFAULT 'primary',
  duty_timings text,
  photo_doc_id uuid,
  public_photo_doc_id uuid,
  lawful_basis_type public.lawful_basis_type NOT NULL DEFAULT 'pending_legal_review',
  notice_acknowledged_at timestamptz,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  effective_from date NOT NULL DEFAULT CURRENT_DATE,
  effective_to date,
  is_active boolean NOT NULL DEFAULT true,
  verified_by uuid REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pharmacy_id, id),
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  -- AUD-DB-03: Composite FKs guarantee photo documents belong strictly to the same pharmacy
  CONSTRAINT fk_assignment_pending_photo
    FOREIGN KEY (pharmacy_id, photo_doc_id)
    REFERENCES public.documents(pharmacy_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_assignment_public_photo
    FOREIGN KEY (pharmacy_id, public_photo_doc_id)
    REFERENCES public.documents(pharmacy_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX idx_assignments_pharmacy_active
  ON public.pharmacy_pharmacist_assignments (pharmacy_id, is_active);

-- Non-unique index for non-leaking ghost-pharmacist conflict checks
CREATE INDEX idx_assignments_uppc_active
  ON public.pharmacy_pharmacist_assignments (lower(uppc_registration_no), is_active);

-- Prevent duplicate identical active assignment on the exact same UPPC inside one pharmacy
CREATE UNIQUE INDEX uq_assignments_same_pharmacy_active_uppc
  ON public.pharmacy_pharmacist_assignments (pharmacy_id, lower(uppc_registration_no))
  WHERE is_active = true;

ALTER TABLE public.pharmacist_registry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_pharmacist_assignments ENABLE ROW LEVEL SECURITY;

-- pharmacist_registry: STRICTLY locked to super_admin / server only (SQL-AUD-03: 0 support_reviewer bulk SELECT)
REVOKE ALL ON public.pharmacist_registry FROM anon, authenticated;
GRANT SELECT ON public.pharmacist_registry TO authenticated;

CREATE POLICY pharmacist_registry_select_super_admin_only
  ON public.pharmacist_registry FOR SELECT
  TO authenticated
  USING (app_internal.is_super_admin());

-- Scoped conflict helper for reviewers: returns boolean/count for an existing assignment UUID only (never accepts UPPC string, never returns UPPC number)
CREATE OR REPLACE FUNCTION public.get_assignment_conflict_summary(p_assignment_id uuid)
RETURNS TABLE (has_active_conflict boolean, other_active_pharmacy_count integer)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_pharmacy_id uuid;
  v_uppc_lower text;
  v_other_count integer;
BEGIN
  IF NOT app_internal.is_reviewer_or_admin() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT pharmacy_id, lower(uppc_registration_no)
  INTO v_pharmacy_id, v_uppc_lower
  FROM public.pharmacy_pharmacist_assignments
  WHERE id = p_assignment_id;

  IF v_pharmacy_id IS NULL THEN
    RETURN;
  END IF;

  SELECT count(DISTINCT pharmacy_id)::integer
  INTO v_other_count
  FROM public.pharmacy_pharmacist_assignments
  WHERE lower(uppc_registration_no) = v_uppc_lower
    AND is_active = true
    AND effective_to IS NULL
    AND pharmacy_id <> v_pharmacy_id;

  RETURN QUERY SELECT (v_other_count > 0), v_other_count;
END;
$$;
REVOKE ALL ON FUNCTION public.get_assignment_conflict_summary(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_assignment_conflict_summary(uuid) TO authenticated;

-- pharmacy_pharmacist_assignments: tenant-owned; AUD-2B-01 blocks direct UPDATE of verification_status
REVOKE ALL ON public.pharmacy_pharmacist_assignments FROM anon, authenticated;
GRANT SELECT, INSERT ON public.pharmacy_pharmacist_assignments TO authenticated;

CREATE POLICY assignments_select_member_or_admin
  ON public.pharmacy_pharmacist_assignments FOR SELECT
  TO authenticated
  USING (
    app_internal.is_pharmacy_member(pharmacy_id)
    OR app_internal.is_reviewer_or_admin()
  );

CREATE POLICY assignments_insert_pending_member
  ON public.pharmacy_pharmacist_assignments FOR INSERT
  TO authenticated
  WITH CHECK (
    app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner','admin']::public.pharmacy_member_role[])
    AND verification_status = 'pending'::public.verification_status
    AND public_photo_doc_id IS NULL
    AND verified_by IS NULL
    AND verified_at IS NULL
  );
