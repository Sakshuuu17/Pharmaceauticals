-- Migration 012: Document Lifecycle, Malware Scan Status & Atomic Review/Promotion RPCs
-- Local Phase 2D.3 migration (no production changes)

CREATE TYPE public.document_review_status AS ENUM (
  'pending_upload',
  'uploaded',
  'pending_review',
  'approved',
  'rejected',
  'replacement_required',
  'expired',
  'revoked'
);

CREATE TYPE public.malware_scan_status AS ENUM (
  'pending_scan',
  'clean',
  'infected',
  'scan_unavailable'
);

ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS review_status public.document_review_status NOT NULL DEFAULT 'pending_review',
  ADD COLUMN IF NOT EXISTS scan_status public.malware_scan_status NOT NULL DEFAULT 'pending_scan',
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_note text,
  ADD COLUMN IF NOT EXISTS replaced_by_doc_id uuid REFERENCES public.documents(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS expires_on date,
  ADD COLUMN IF NOT EXISTS promoted_from_doc_id uuid REFERENCES public.documents(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_documents_review_status
  ON public.documents (review_status, created_at DESC)
  WHERE is_deleted = false;

-- Ensure authenticated inserts can only create pending_review + pending_scan metadata
DROP POLICY IF EXISTS documents_insert_private_pending_only ON public.documents;
CREATE POLICY documents_insert_private_pending_only
  ON public.documents FOR INSERT
  TO authenticated
  WITH CHECK (
    app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner','admin']::public.pharmacy_member_role[])
    AND uploaded_by = auth.uid()
    AND bucket = 'private_docs'::public.bucket_type
    AND review_status = 'pending_review'::public.document_review_status
    AND scan_status = 'pending_scan'::public.malware_scan_status
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND doc_category IN (
      'licence_scan'::public.doc_category,
      'pharmacist_photo_pending'::public.doc_category,
      'storefront_image_pending'::public.doc_category,
      'ownership_proof'::public.doc_category,
      'other'::public.doc_category
    )
  );

-- Atomic document review RPC (prevents concurrent reviewer overwrites)
CREATE OR REPLACE FUNCTION public.review_document_atomic(
  p_document_id uuid,
  p_admin_user_id uuid,
  p_review_status public.document_review_status,
  p_review_note text,
  p_ip_hash text
)
RETURNS TABLE (
  document_id uuid,
  pharmacy_id uuid,
  new_review_status public.document_review_status
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_doc public.documents%ROWTYPE;
  v_is_member boolean;
  v_action text;
BEGIN
  IF p_review_status NOT IN (
    'approved'::public.document_review_status,
    'rejected'::public.document_review_status,
    'replacement_required'::public.document_review_status,
    'expired'::public.document_review_status,
    'revoked'::public.document_review_status
  ) THEN
    RAISE EXCEPTION 'INVALID_REVIEW_STATUS' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_doc
  FROM public.documents
  WHERE id = p_document_id
    AND is_deleted = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DOCUMENT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_doc.bucket <> 'private_docs'::public.bucket_type THEN
    RAISE EXCEPTION 'INVALID_BUCKET_FOR_REVIEW' USING ERRCODE = 'P0001';
  END IF;

  -- Prevent self-approval of own pharmacy's document
  SELECT EXISTS (
    SELECT 1
    FROM public.pharmacy_memberships pm
    WHERE pm.pharmacy_id = v_doc.pharmacy_id
      AND pm.user_id = p_admin_user_id
      AND pm.is_active = true
      AND pm.effective_to IS NULL
  ) INTO v_is_member;

  IF v_is_member OR v_doc.uploaded_by = p_admin_user_id THEN
    RAISE EXCEPTION 'SELF_APPROVAL_FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  IF v_doc.review_status IN ('revoked'::public.document_review_status, 'expired'::public.document_review_status) THEN
    RAISE EXCEPTION 'DOCUMENT_TERMINAL_STATUS:%', v_doc.review_status USING ERRCODE = 'P0001';
  END IF;

  IF v_doc.review_status <> 'pending_review'::public.document_review_status
     AND p_review_status IN ('approved'::public.document_review_status, 'rejected'::public.document_review_status) THEN
    RAISE EXCEPTION 'ALREADY_REVIEWED:%', v_doc.review_status USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.documents
  SET
    review_status = p_review_status,
    reviewed_by = p_admin_user_id,
    reviewed_at = now(),
    review_note = NULLIF(trim(COALESCE(p_review_note, '')), '')
  WHERE id = v_doc.id;

  v_action := CASE p_review_status
    WHEN 'approved'::public.document_review_status THEN 'document.approved'
    WHEN 'rejected'::public.document_review_status THEN 'document.rejected'
    WHEN 'replacement_required'::public.document_review_status THEN 'document.replacement_requested'
    WHEN 'expired'::public.document_review_status THEN 'document.expired'
    ELSE 'document.revoked'
  END;

  INSERT INTO public.audit_logs (
    action,
    actor_user_id,
    actor_role,
    entity_type,
    entity_id,
    pharmacy_id,
    ip_hash,
    summary
  )
  VALUES (
    v_action,
    p_admin_user_id,
    'super_admin',
    'documents',
    v_doc.id,
    v_doc.pharmacy_id,
    p_ip_hash,
    jsonb_build_object('reviewStatus', p_review_status, 'category', v_doc.doc_category)
  );

  RETURN QUERY SELECT v_doc.id, v_doc.pharmacy_id, p_review_status;
END;
$$;

REVOKE ALL ON FUNCTION public.review_document_atomic(uuid, uuid, public.document_review_status, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_document_atomic(uuid, uuid, public.document_review_status, text, text) TO service_role;

-- Atomic public_media promotion registration RPC (called after Storage copy succeeds)
CREATE OR REPLACE FUNCTION public.promote_storefront_document_atomic(
  p_source_doc_id uuid,
  p_admin_user_id uuid,
  p_public_object_path text,
  p_mime_type text,
  p_size_bytes integer,
  p_ip_hash text
)
RETURNS TABLE (
  public_doc_id uuid,
  pharmacy_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_src public.documents%ROWTYPE;
  v_pub_id uuid;
BEGIN
  SELECT * INTO v_src
  FROM public.documents
  WHERE id = p_source_doc_id
    AND is_deleted = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DOCUMENT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_src.bucket <> 'private_docs'::public.bucket_type
     OR v_src.doc_category <> 'storefront_image_pending'::public.doc_category THEN
    RAISE EXCEPTION 'PRIVATE_DOCUMENT_PROMOTION_FORBIDDEN' USING ERRCODE = 'P0001';
  END IF;

  IF v_src.review_status <> 'approved'::public.document_review_status THEN
    RAISE EXCEPTION 'DOCUMENT_NOT_APPROVED' USING ERRCODE = 'P0001';
  END IF;

  IF v_src.scan_status <> 'clean'::public.malware_scan_status THEN
    RAISE EXCEPTION 'SCAN_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.documents (
    pharmacy_id,
    bucket,
    object_path,
    doc_category,
    mime_type,
    size_bytes,
    uploaded_by,
    review_status,
    scan_status,
    reviewed_by,
    reviewed_at,
    promoted_from_doc_id
  )
  VALUES (
    v_src.pharmacy_id,
    'public_media'::public.bucket_type,
    p_public_object_path,
    'storefront_image_approved'::public.doc_category,
    p_mime_type,
    p_size_bytes,
    p_admin_user_id,
    'approved'::public.document_review_status,
    'clean'::public.malware_scan_status,
    p_admin_user_id,
    now(),
    v_src.id
  )
  RETURNING id INTO v_pub_id;

  UPDATE public.pharmacies
  SET storefront_image_doc_id = v_pub_id
  WHERE id = v_src.pharmacy_id;

  INSERT INTO public.audit_logs (
    action,
    actor_user_id,
    actor_role,
    entity_type,
    entity_id,
    pharmacy_id,
    ip_hash,
    summary
  )
  VALUES (
    'document.promoted_public',
    p_admin_user_id,
    'super_admin',
    'documents',
    v_pub_id,
    v_src.pharmacy_id,
    p_ip_hash,
    jsonb_build_object('sourceDocId', v_src.id, 'bucket', 'public_media')
  );

  RETURN QUERY SELECT v_pub_id, v_src.pharmacy_id;
END;
$$;

REVOKE ALL ON FUNCTION public.promote_storefront_document_atomic(uuid, uuid, text, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.promote_storefront_document_atomic(uuid, uuid, text, text, integer, text) TO service_role;
