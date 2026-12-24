-- Migration 007: Medicine Categories, Master Medicines & Pharmacy Medicine Listings (OQ-21 Hybrid)

CREATE TABLE public.medicine_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.medicines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES public.medicine_categories(id) ON DELETE RESTRICT,
  brand_name text NOT NULL,
  generic_name text NOT NULL,
  manufacturer text NOT NULL,
  dosage_form text NOT NULL,
  strength text NOT NULL,
  is_verified_master boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_medicines_brand_trgm
  ON public.medicines USING gin (brand_name gin_trgm_ops);
CREATE INDEX idx_medicines_generic_trgm
  ON public.medicines USING gin (generic_name gin_trgm_ops);

CREATE TABLE public.pharmacy_medicines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  medicine_id uuid REFERENCES public.medicines(id) ON DELETE RESTRICT,
  custom_brand_name text,
  custom_generic_name text,
  custom_manufacturer text,
  mrp_optional numeric(10, 2) CHECK (mrp_optional IS NULL OR mrp_optional >= 0),
  ptr_optional numeric(10, 2) CHECK (ptr_optional IS NULL OR ptr_optional >= 0),
  ptc_optional numeric(10, 2) CHECK (ptc_optional IS NULL OR ptc_optional >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pharmacy_id, id),
  -- Must reference master medicine OR supply custom brand/generic names
  CHECK (
    medicine_id IS NOT NULL
    OR (custom_brand_name IS NOT NULL AND custom_generic_name IS NOT NULL)
  )
);

CREATE INDEX idx_pharmacy_medicines_active
  ON public.pharmacy_medicines (pharmacy_id, is_active);

CREATE TRIGGER trg_pharmacy_medicines_updated_at
  BEFORE UPDATE ON public.pharmacy_medicines
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.medicine_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_medicines ENABLE ROW LEVEL SECURITY;

-- Categories & Master Medicines: public read for active/verified; super_admin write
REVOKE ALL ON public.medicine_categories FROM anon, authenticated;
GRANT SELECT ON public.medicine_categories TO anon, authenticated;
GRANT INSERT, UPDATE ON public.medicine_categories TO authenticated;

CREATE POLICY categories_select_anon_active
  ON public.medicine_categories FOR SELECT
  TO anon
  USING (is_active = true);

CREATE POLICY categories_select_auth
  ON public.medicine_categories FOR SELECT
  TO authenticated
  USING (is_active = true OR app_internal.is_reviewer_or_admin());

CREATE POLICY categories_write_super_admin
  ON public.medicine_categories FOR ALL
  TO authenticated
  USING (app_internal.is_super_admin())
  WITH CHECK (app_internal.is_super_admin());

REVOKE ALL ON public.medicines FROM anon, authenticated;
GRANT SELECT ON public.medicines TO anon, authenticated;
GRANT INSERT, UPDATE ON public.medicines TO authenticated;

CREATE POLICY medicines_select_anon_verified
  ON public.medicines FOR SELECT
  TO anon
  USING (is_verified_master = true);

CREATE POLICY medicines_select_auth
  ON public.medicines FOR SELECT
  TO authenticated
  USING (is_verified_master = true OR app_internal.is_reviewer_or_admin());

CREATE POLICY medicines_write_super_admin
  ON public.medicines FOR ALL
  TO authenticated
  USING (app_internal.is_super_admin())
  WITH CHECK (app_internal.is_super_admin());

-- Pharmacy Medicines: strictly tenant-scoped; public reads via curated view in 010
REVOKE ALL ON public.pharmacy_medicines FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.pharmacy_medicines TO authenticated;

CREATE POLICY pharmacy_medicines_select_member_or_admin
  ON public.pharmacy_medicines FOR SELECT
  TO authenticated
  USING (app_internal.is_pharmacy_member(pharmacy_id) OR app_internal.is_reviewer_or_admin());

CREATE POLICY pharmacy_medicines_insert_member
  ON public.pharmacy_medicines FOR INSERT
  TO authenticated
  WITH CHECK (
    app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner','admin']::public.pharmacy_member_role[])
  );

CREATE POLICY pharmacy_medicines_update_member
  ON public.pharmacy_medicines FOR UPDATE
  TO authenticated
  USING (
    app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner','admin']::public.pharmacy_member_role[])
  )
  WITH CHECK (
    app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner','admin']::public.pharmacy_member_role[])
  );
