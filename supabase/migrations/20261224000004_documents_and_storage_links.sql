-- Migration 004: Documents Metadata & Tenant-Scoped Composite FK on Pharmacies

CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  bucket public.bucket_type NOT NULL,
  object_path text NOT NULL,
  doc_category public.doc_category NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  uploaded_by uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pharmacy_id, id),
  UNIQUE (bucket, object_path),
  -- Ensure object_path always starts with `<pharmacy_id>/`
  CHECK (object_path LIKE (pharmacy_id::text || '/%'))
);

CREATE INDEX idx_documents_pharmacy_category
  ON public.documents (pharmacy_id, doc_category, is_deleted);

-- AUD-2B-03: Composite FK prevents Pharmacy A from referencing Pharmacy B's storefront image.
-- Uses ON DELETE RESTRICT (soft-delete via is_deleted = true; avoids composite SET NULL nullifying PK id).
ALTER TABLE public.pharmacies
  ADD CONSTRAINT fk_pharmacies_storefront_doc
  FOREIGN KEY (id, storefront_image_doc_id)
  REFERENCES public.documents(pharmacy_id, id)
  ON DELETE RESTRICT;

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.documents FROM anon, authenticated;
GRANT SELECT, INSERT ON public.documents TO authenticated;

CREATE POLICY documents_select_member_or_admin
  ON public.documents FOR SELECT
  TO authenticated
  USING (
    (app_internal.is_pharmacy_member(pharmacy_id) AND is_deleted = false)
    OR app_internal.is_reviewer_or_admin()
  );

-- AUD-SEC-01 & AUD-2B-07: Members may only register metadata for `private_docs` pending categories.
-- `public_media` entries are inserted strictly by trusted server-side promotion flows.
CREATE POLICY documents_insert_private_pending_only
  ON public.documents FOR INSERT
  TO authenticated
  WITH CHECK (
    app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner','admin']::public.pharmacy_member_role[])
    AND uploaded_by = auth.uid()
    AND bucket = 'private_docs'::public.bucket_type
    AND doc_category IN (
      'licence_scan'::public.doc_category,
      'pharmacist_photo_pending'::public.doc_category,
      'storefront_image_pending'::public.doc_category,
      'ownership_proof'::public.doc_category,
      'other'::public.doc_category
    )
  );
