-- Migration 010: Curated Public Views & Storage Buckets / Policies
-- Phase 2B.2 Corrections: SQL-AUD-01 (exclude temporarily_unpublished; omit legal_name, issued_on, retention_due_on), SQL-AUD-04b (strict canonical UUID regex)

-- 1. Curated Public Views (explicit column projection; excludes internal UUIDs, private docs, drafts)
CREATE OR REPLACE VIEW public.public_pharmacy_profiles AS
SELECT
  p.id,
  p.slug,
  p.display_name,
  p.pharmacy_type,
  p.status,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.address_line ELSE NULL END AS address_line,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.district ELSE NULL END AS district,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.city ELSE NULL END AS city,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.pincode ELSE NULL END AS pincode,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.public_phone ELSE NULL END AS public_phone,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.public_email ELSE NULL END AS public_email,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.operating_hours ELSE NULL END AS operating_hours,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN d.object_path ELSE NULL END AS storefront_image_path,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.last_stock_published_at ELSE NULL END AS last_stock_published_at
FROM public.pharmacies p
LEFT JOIN public.documents d
  ON d.pharmacy_id = p.id
  AND d.id = p.storefront_image_doc_id
  AND d.bucket = 'public_media'::public.bucket_type
  AND d.is_deleted = false
WHERE p.status IN (
  'approved_active'::public.pharmacy_status,
  'suspended'::public.pharmacy_status,
  'permanently_closed'::public.pharmacy_status
);

CREATE OR REPLACE VIEW public.public_pharmacy_slug_redirects AS
SELECT
  psh.old_slug,
  p.slug AS current_slug
FROM public.pharmacy_slug_history psh
JOIN public.pharmacies p ON p.id = psh.pharmacy_id
WHERE p.status IN (
  'approved_active'::public.pharmacy_status,
  'suspended'::public.pharmacy_status,
  'permanently_closed'::public.pharmacy_status
);

-- SQL-AUD-01 & AUD-SEC-05: Omit issued_on & retention_due_on pending legal review; zero scan URLs
CREATE OR REPLACE VIEW public.public_pharmacy_licences AS
SELECT
  pl.id,
  pl.pharmacy_id,
  pl.form_type,
  pl.licence_number,
  pl.licence_holder_name,
  pl.verification_status
FROM public.pharmacy_licences pl
JOIN public.pharmacies p ON p.id = pl.pharmacy_id
WHERE p.status = 'approved_active'::public.pharmacy_status
  AND pl.is_current = true
  AND pl.verification_status IN (
    'verified'::public.verification_status,
    'retention_overdue'::public.verification_status,
    'suspended'::public.verification_status,
    'cancelled'::public.verification_status
  );

CREATE OR REPLACE VIEW public.public_pharmacy_pharmacists AS
SELECT
  ppa.id,
  ppa.pharmacy_id,
  ppa.full_name,
  ppa.qualification,
  ppa.uppc_registration_no,
  ppa.assignment_role,
  ppa.duty_timings,
  d.object_path AS approved_photo_path
FROM public.pharmacy_pharmacist_assignments ppa
JOIN public.pharmacies p ON p.id = ppa.pharmacy_id
LEFT JOIN public.documents d
  ON d.pharmacy_id = ppa.pharmacy_id
  AND d.id = ppa.public_photo_doc_id
  AND d.bucket = 'public_media'::public.bucket_type
  AND d.is_deleted = false
WHERE p.status = 'approved_active'::public.pharmacy_status
  AND ppa.is_active = true
  AND ppa.effective_to IS NULL
  AND ppa.verification_status = 'verified'::public.verification_status;

-- AUD-2B-02: Curated published stock view (zero published_by UUIDs, zero draft rows)
CREATE OR REPLACE VIEW public.public_published_stock AS
SELECT
  ssi.pharmacy_id,
  sps.published_at,
  pm.id AS pharmacy_medicine_id,
  COALESCE(m.brand_name, pm.custom_brand_name) AS brand_name,
  COALESCE(m.generic_name, pm.custom_generic_name) AS generic_name,
  COALESCE(m.manufacturer, pm.custom_manufacturer) AS manufacturer,
  m.dosage_form,
  m.strength,
  mc.name AS category_name,
  mc.slug AS category_slug,
  ssi.availability_status,
  ssi.quantity_optional,
  pm.mrp_optional,
  CASE
    WHEN (SELECT (value::text)::boolean FROM public.platform_settings WHERE key = 'enable_hospital_ptr_ptc') = true
      AND p.pharmacy_type = 'hospital'::public.pharmacy_type
    THEN pm.ptr_optional
    ELSE NULL
  END AS ptr_optional,
  CASE
    WHEN (SELECT (value::text)::boolean FROM public.platform_settings WHERE key = 'enable_hospital_ptr_ptc') = true
      AND p.pharmacy_type = 'hospital'::public.pharmacy_type
    THEN pm.ptc_optional
    ELSE NULL
  END AS ptc_optional
FROM public.stock_snapshot_items ssi
JOIN public.stock_publication_snapshots sps
  ON sps.pharmacy_id = ssi.pharmacy_id AND sps.id = ssi.snapshot_id
JOIN public.pharmacies p
  ON p.id = ssi.pharmacy_id
JOIN public.pharmacy_medicines pm
  ON pm.pharmacy_id = ssi.pharmacy_id AND pm.id = ssi.pharmacy_medicine_id
LEFT JOIN public.medicines m
  ON m.id = pm.medicine_id
LEFT JOIN public.medicine_categories mc
  ON mc.id = m.category_id
WHERE p.status = 'approved_active'::public.pharmacy_status
  AND sps.is_current = true
  AND pm.is_active = true;

GRANT SELECT ON public.public_pharmacy_profiles TO anon, authenticated;
GRANT SELECT ON public.public_pharmacy_slug_redirects TO anon, authenticated;
GRANT SELECT ON public.public_pharmacy_licences TO anon, authenticated;
GRANT SELECT ON public.public_pharmacy_pharmacists TO anon, authenticated;
GRANT SELECT ON public.public_published_stock TO anon, authenticated;

-- 2. Storage Buckets & Strict Storage RLS (AUD-SEC-01, AUD-2B-07, SQL-AUD-04b)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('private_docs', 'private_docs', false, 5242880, ARRAY['application/pdf', 'image/jpeg', 'image/png']),
  ('public_media', 'public_media', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- SQL-AUD-04b: Strict canonical UUID regex + traversal rejection before ::uuid cast
CREATE POLICY storage_private_docs_select
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'private_docs'
    AND name NOT LIKE '%..%'
    AND (
      app_internal.is_reviewer_or_admin()
      OR (
        (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        AND app_internal.is_pharmacy_member(((storage.foldername(name))[1])::uuid)
      )
    )
  );

CREATE POLICY storage_private_docs_insert
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'private_docs'
    AND name NOT LIKE '%..%'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    AND app_internal.is_pharmacy_member(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner','admin']::public.pharmacy_member_role[]
    )
  );

-- public_media: public read; ZERO direct INSERT/UPDATE/DELETE from anon or authenticated (AUD-2B-07)
CREATE POLICY storage_public_media_select
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'public_media');
