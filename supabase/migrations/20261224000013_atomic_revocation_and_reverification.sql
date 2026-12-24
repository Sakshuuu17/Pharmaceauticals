-- Migration 013: Reliable Two-Phase Document Revocation & Atomic Legal Re-verification
-- Remediates DOC-AUD-01 and PROF-AUD-02 (local Phase 2D.5 migration only)

ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS storage_deleted_at timestamptz;

-- Phase 1 of promoted document revocation:
-- Atomically detaches storefront_image_doc_id, marks document revoked/deleted in DB,
-- and records initiation audit event while keeping storage_deleted_at NULL until Storage removal succeeds.
CREATE OR REPLACE FUNCTION public.begin_revoke_promoted_document_atomic(
  p_public_doc_id uuid,
  p_admin_user_id uuid,
  p_reason text,
  p_ip_hash text
)
RETURNS TABLE (
  pharmacy_id uuid,
  object_path text,
  already_completed boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_doc public.documents%ROWTYPE;
BEGIN
  IF length(trim(COALESCE(p_reason, ''))) < 5 THEN
    RAISE EXCEPTION 'REVOCATION_REASON_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_doc
  FROM public.documents
  WHERE id = p_public_doc_id
    AND bucket = 'public_media'::public.bucket_type
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DOCUMENT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_doc.review_status = 'revoked'::public.document_review_status
     AND v_doc.storage_deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'ALREADY_REVOKED' USING ERRCODE = 'P0001';
  END IF;

  -- Immediately detach from public storefront profile so no further public exposure occurs
  UPDATE public.pharmacies
  SET storefront_image_doc_id = NULL
  WHERE id = v_doc.pharmacy_id
    AND storefront_image_doc_id = v_doc.id;

  UPDATE public.documents
  SET
    review_status = 'revoked'::public.document_review_status,
    is_deleted = true,
    review_note = trim(p_reason),
    reviewed_by = p_admin_user_id,
    reviewed_at = now()
  WHERE id = v_doc.id;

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
    'document.revocation.initiated',
    p_admin_user_id,
    'super_admin',
    'documents',
    v_doc.id,
    v_doc.pharmacy_id,
    p_ip_hash,
    jsonb_build_object(
      'reason', trim(p_reason),
      'retry', (v_doc.review_status = 'revoked'::public.document_review_status)
    )
  );

  RETURN QUERY SELECT v_doc.pharmacy_id, v_doc.object_path, false;
END;
$$;

REVOKE ALL ON FUNCTION public.begin_revoke_promoted_document_atomic(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_revoke_promoted_document_atomic(uuid, uuid, text, text) TO service_role;

-- Phase 2 of promoted document revocation:
-- Called only after Supabase Storage confirms object removal; records storage_deleted_at
-- and writes the final document.revoked audit event atomically.
CREATE OR REPLACE FUNCTION public.complete_revoke_promoted_document_atomic(
  p_public_doc_id uuid,
  p_admin_user_id uuid,
  p_reason text,
  p_ip_hash text
)
RETURNS TABLE (
  pharmacy_id uuid,
  completed boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_doc public.documents%ROWTYPE;
BEGIN
  SELECT * INTO v_doc
  FROM public.documents
  WHERE id = p_public_doc_id
    AND bucket = 'public_media'::public.bucket_type
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'DOCUMENT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_doc.storage_deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'ALREADY_REVOKED' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.documents
  SET storage_deleted_at = now()
  WHERE id = v_doc.id;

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
    'document.revoked',
    p_admin_user_id,
    'super_admin',
    'documents',
    v_doc.id,
    v_doc.pharmacy_id,
    p_ip_hash,
    jsonb_build_object('reason', trim(COALESCE(p_reason, '')), 'storageDeleted', true)
  );

  RETURN QUERY SELECT v_doc.pharmacy_id, true;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_revoke_promoted_document_atomic(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_revoke_promoted_document_atomic(uuid, uuid, text, text) TO service_role;

-- PROF-AUD-02: Atomic legal-identity re-verification request RPC
CREATE OR REPLACE FUNCTION public.request_legal_reverification_atomic(
  p_pharmacy_id uuid,
  p_actor_user_id uuid,
  p_actor_role text,
  p_payload_snapshot jsonb,
  p_reason text,
  p_ip_hash text
)
RETURNS TABLE (
  application_id uuid,
  new_status public.pharmacy_status
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_pharmacy public.pharmacies%ROWTYPE;
  v_app_id uuid;
BEGIN
  SELECT * INTO v_pharmacy
  FROM public.pharmacies
  WHERE id = p_pharmacy_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PHARMACY_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_pharmacy.status <> 'approved_active'::public.pharmacy_status THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.pharmacy_applications (
    pharmacy_id,
    application_type,
    submitted_by,
    payload_snapshot,
    status
  )
  VALUES (
    v_pharmacy.id,
    're_verification'::public.application_type,
    p_actor_user_id,
    p_payload_snapshot,
    'pending_review'::public.pharmacy_status
  )
  RETURNING id INTO v_app_id;

  UPDATE public.pharmacies
  SET status = 're_verification_required'::public.pharmacy_status
  WHERE id = v_pharmacy.id;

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
    'pharmacy.reverification.requested',
    p_actor_user_id,
    p_actor_role,
    'pharmacy_applications',
    v_app_id,
    v_pharmacy.id,
    p_ip_hash,
    jsonb_build_object('reason', p_reason)
  );

  RETURN QUERY SELECT v_app_id, 're_verification_required'::public.pharmacy_status;
END;
$$;

REVOKE ALL ON FUNCTION public.request_legal_reverification_atomic(uuid, uuid, text, jsonb, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_legal_reverification_atomic(uuid, uuid, text, jsonb, text, text) TO service_role;
