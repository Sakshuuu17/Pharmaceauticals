-- Migration 003: Pharmacies, Slug History & Memberships

CREATE TABLE public.pharmacies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  legal_name text NOT NULL,
  display_name text NOT NULL,
  pharmacy_type public.pharmacy_type NOT NULL DEFAULT 'retail',
  status public.pharmacy_status NOT NULL DEFAULT 'draft',
  address_line text NOT NULL,
  district text NOT NULL,
  city text NOT NULL,
  pincode text NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  public_phone text,
  public_email text,
  operating_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  storefront_image_doc_id uuid,
  last_stock_published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_pharmacies_status_location
  ON public.pharmacies (status, district, city);
CREATE INDEX idx_pharmacies_pincode
  ON public.pharmacies (pincode);
CREATE INDEX idx_pharmacies_display_name_trgm
  ON public.pharmacies USING gin (display_name gin_trgm_ops);

CREATE TRIGGER trg_pharmacies_updated_at
  BEFORE UPDATE ON public.pharmacies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.pharmacy_slug_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  old_slug text NOT NULL UNIQUE CHECK (old_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  changed_by uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  reason text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.pharmacy_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  member_role public.pharmacy_member_role NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

CREATE UNIQUE INDEX uq_pharmacy_memberships_active
  ON public.pharmacy_memberships (pharmacy_id, user_id)
  WHERE is_active = true;

CREATE INDEX idx_pharmacy_memberships_user
  ON public.pharmacy_memberships (user_id, is_active);

-- SQL-AUD-02: Placed in non-exposed `app_internal` schema with least-privilege EXECUTE
CREATE OR REPLACE FUNCTION app_internal.is_pharmacy_member(
  p_pharmacy_id uuid,
  p_roles public.pharmacy_member_role[] DEFAULT ARRAY['owner','admin','staff']::public.pharmacy_member_role[]
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pharmacy_memberships pm
    JOIN public.user_profiles up ON up.id = pm.user_id
    WHERE pm.pharmacy_id = p_pharmacy_id
      AND pm.user_id = auth.uid()
      AND pm.is_active = true
      AND pm.effective_to IS NULL
      AND up.status = 'active'
      AND pm.member_role = ANY(p_roles)
  );
$$;
REVOKE ALL ON FUNCTION app_internal.is_pharmacy_member(uuid, public.pharmacy_member_role[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_internal.is_pharmacy_member(uuid, public.pharmacy_member_role[]) TO authenticated;

-- RLS
ALTER TABLE public.pharmacies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_slug_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_memberships ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.pharmacies FROM anon, authenticated;
GRANT SELECT ON public.pharmacies TO authenticated;
GRANT UPDATE (display_name, public_phone, public_email, operating_hours) ON public.pharmacies TO authenticated;

CREATE POLICY pharmacies_select_member_or_admin
  ON public.pharmacies FOR SELECT
  TO authenticated
  USING (
    app_internal.is_pharmacy_member(id)
    OR app_internal.is_reviewer_or_admin()
  );

CREATE POLICY pharmacies_update_non_state_member
  ON public.pharmacies FOR UPDATE
  TO authenticated
  USING (
    app_internal.is_pharmacy_member(id, ARRAY['owner','admin']::public.pharmacy_member_role[])
    AND status NOT IN ('suspended', 'permanently_closed', 'rejected')
  )
  WITH CHECK (
    app_internal.is_pharmacy_member(id, ARRAY['owner','admin']::public.pharmacy_member_role[])
  );

REVOKE ALL ON public.pharmacy_slug_history FROM anon, authenticated;
GRANT SELECT ON public.pharmacy_slug_history TO authenticated;

CREATE POLICY slug_history_select_member_or_admin
  ON public.pharmacy_slug_history FOR SELECT
  TO authenticated
  USING (app_internal.is_pharmacy_member(pharmacy_id) OR app_internal.is_reviewer_or_admin());

REVOKE ALL ON public.pharmacy_memberships FROM anon, authenticated;
GRANT SELECT ON public.pharmacy_memberships TO authenticated;

CREATE POLICY memberships_select_own_or_admin
  ON public.pharmacy_memberships FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner']::public.pharmacy_member_role[])
    OR app_internal.is_reviewer_or_admin()
  );
