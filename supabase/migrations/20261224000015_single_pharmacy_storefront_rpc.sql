-- Migration 015: Single-Pharmacy Storefront Scope & View Privilege Revocation
-- Phase 2F.1.2.5.1:
-- 1. Revoke anon and authenticated SELECT on all five multi-tenant public_* views
--    to prevent direct PostgREST tenant enumeration.
-- 2. Add neutral, non-demo private platform_settings keys (client_pharmacy_slug = null,
--    public_stock_enabled = false). Zero demo data in migrations.
-- 3. Provide parameterless SECURITY DEFINER RPC public.get_configured_storefront()
--    with empty search_path, schema-qualified references, explicit allowlist,
--    and EXECUTE granted strictly to service_role.

REVOKE SELECT ON public.public_pharmacy_profiles FROM anon, authenticated;
REVOKE SELECT ON public.public_pharmacy_slug_redirects FROM anon, authenticated;
REVOKE SELECT ON public.public_pharmacy_licences FROM anon, authenticated;
REVOKE SELECT ON public.public_pharmacy_pharmacists FROM anon, authenticated;
REVOKE SELECT ON public.public_published_stock FROM anon, authenticated;

INSERT INTO public.platform_settings (key, value, is_public) VALUES
  ('client_pharmacy_slug', 'null'::jsonb, false),
  ('public_stock_enabled', 'false'::jsonb, false)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_configured_storefront()
RETURNS TABLE (
  slug text,
  display_name text,
  pharmacy_type public.pharmacy_type,
  status public.pharmacy_status,
  address_line text,
  district text,
  city text,
  pincode text,
  public_phone text,
  public_email text,
  operating_hours jsonb,
  description text,
  storefront_image_doc_id uuid,
  last_stock_published_at timestamptz,
  licences jsonb,
  pharmacists jsonb,
  stock_enabled boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_slug text;
  v_stock_enabled boolean := false;
BEGIN
  SELECT CASE
    WHEN jsonb_typeof(ps.value) = 'string' THEN NULLIF(btrim(ps.value #>> '{}'), '')
    ELSE NULL
  END
  INTO v_slug
  FROM public.platform_settings ps
  WHERE ps.key = 'client_pharmacy_slug'
    AND ps.is_public = false;

  IF v_slug IS NULL OR v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN
    RETURN;
  END IF;

  SELECT COALESCE(
    (
      SELECT CASE
        WHEN jsonb_typeof(ps.value) = 'boolean' THEN (ps.value #>> '{}')::boolean
        ELSE false
      END
      FROM public.platform_settings ps
      WHERE ps.key = 'public_stock_enabled'
        AND ps.is_public = false
    ),
    false
  )
  INTO v_stock_enabled;

  RETURN QUERY
  SELECT
    p.slug,
    p.display_name,
    p.pharmacy_type,
    p.status,
    CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.address_line ELSE NULL END,
    CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.district ELSE NULL END,
    CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.city ELSE NULL END,
    CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.pincode ELSE NULL END,
    CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.public_phone ELSE NULL END,
    CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.public_email ELSE NULL END,
    CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.operating_hours ELSE NULL END,
    CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.description ELSE NULL END,
    CASE
      WHEN p.status = 'approved_active'::public.pharmacy_status AND d.id IS NOT NULL THEN d.id
      ELSE NULL
    END,
    CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.last_stock_published_at ELSE NULL END,
    CASE
      WHEN p.status = 'approved_active'::public.pharmacy_status THEN COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'formType', pl.form_type,
              'licenceNumber', pl.licence_number,
              'licenceHolderName', pl.licence_holder_name,
              'verificationStatus', pl.verification_status
            )
            ORDER BY pl.form_type, pl.licence_number
          )
          FROM public.pharmacy_licences pl
          WHERE pl.pharmacy_id = p.id
            AND pl.is_current = true
            AND pl.verification_status IN (
              'verified'::public.verification_status,
              'retention_overdue'::public.verification_status,
              'suspended'::public.verification_status,
              'cancelled'::public.verification_status
            )
        ),
        '[]'::jsonb
      )
      ELSE '[]'::jsonb
    END,
    CASE
      WHEN p.status = 'approved_active'::public.pharmacy_status THEN COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'fullName', ppa.full_name,
              'qualification', ppa.qualification,
              'uppcRegistrationNo', ppa.uppc_registration_no,
              'assignmentRole', ppa.assignment_role,
              'dutyTimings', ppa.duty_timings
            )
            ORDER BY ppa.full_name, ppa.uppc_registration_no
          )
          FROM public.pharmacy_pharmacist_assignments ppa
          WHERE ppa.pharmacy_id = p.id
            AND ppa.is_active = true
            AND ppa.effective_to IS NULL
            AND ppa.verification_status = 'verified'::public.verification_status
        ),
        '[]'::jsonb
      )
      ELSE '[]'::jsonb
    END,
    CASE
      WHEN p.status = 'approved_active'::public.pharmacy_status THEN v_stock_enabled
      ELSE false
    END
  FROM public.pharmacies p
  LEFT JOIN public.documents d
    ON d.pharmacy_id = p.id
    AND d.id = p.storefront_image_doc_id
    AND d.bucket = 'public_media'::public.bucket_type
    AND d.doc_category = 'storefront_image_approved'::public.doc_category
    AND d.review_status = 'approved'::public.document_review_status
    AND d.scan_status = 'clean'::public.malware_scan_status
    AND d.is_deleted = false
    AND d.storage_deleted_at IS NULL
    AND (d.expires_on IS NULL OR d.expires_on >= CURRENT_DATE)
  WHERE p.slug = v_slug
    AND p.status IN (
      'approved_active'::public.pharmacy_status,
      'suspended'::public.pharmacy_status,
      'permanently_closed'::public.pharmacy_status
    );
END;
$$;

ALTER FUNCTION public.get_configured_storefront() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.get_configured_storefront() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_configured_storefront() TO service_role;
