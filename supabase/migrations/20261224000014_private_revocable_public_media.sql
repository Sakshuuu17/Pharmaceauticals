-- Migration 014: Convert public_media to Private Server-Controlled Bucket (DOC-AUD-01)
-- Ensures all revocable storefront media are served exclusively via controlled delivery
-- after authoritative DB eligibility checks, preventing direct Storage URL bypass.

UPDATE storage.buckets
SET public = false
WHERE id = 'public_media';

-- Remove direct anon/authenticated SELECT policy on public_media objects.
-- Server-side controlled delivery uses service_role after DB state verification.
DROP POLICY IF EXISTS storage_public_media_select ON storage.objects;

-- Update public_pharmacy_profiles: omit internal Storage object_path and expose
-- only the safe storefront_image_doc_id when the image is approved, clean, and active.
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
  NULL::text AS storefront_image_path,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.last_stock_published_at ELSE NULL END AS last_stock_published_at,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.description ELSE NULL END AS description,
  CASE
    WHEN p.status = 'approved_active'::public.pharmacy_status AND d.id IS NOT NULL THEN d.id
    ELSE NULL
  END AS storefront_image_doc_id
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
WHERE p.status IN (
  'approved_active'::public.pharmacy_status,
  'suspended'::public.pharmacy_status,
  'permanently_closed'::public.pharmacy_status
);
