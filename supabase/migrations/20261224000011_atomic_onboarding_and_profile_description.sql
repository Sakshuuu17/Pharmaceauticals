-- Migration 011: Atomic Onboarding RPCs (ONB-AUD-01) & Pharmacy Description
-- Local Phase 2D.2 migration (no production changes)

ALTER TABLE public.pharmacies
  ADD COLUMN IF NOT EXISTS description text;

-- Allow authenticated owners/admins to update description alongside non-legal profile fields
GRANT UPDATE (display_name, public_phone, public_email, operating_hours, description)
  ON public.pharmacies TO authenticated;

-- Update curated public view to expose description only when approved_active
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
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.last_stock_published_at ELSE NULL END AS last_stock_published_at,
  CASE WHEN p.status = 'approved_active'::public.pharmacy_status THEN p.description ELSE NULL END AS description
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

-- ONB-AUD-01: Atomic onboarding submission/resubmission with FOR UPDATE row lock
CREATE OR REPLACE FUNCTION public.submit_pharmacy_application_atomic(
  p_pharmacy_id uuid,
  p_actor_user_id uuid,
  p_actor_role text,
  p_payload jsonb,
  p_ip_hash text
)
RETURNS TABLE (
  application_id uuid,
  new_status public.pharmacy_status,
  previous_status public.pharmacy_status
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_prev_status public.pharmacy_status;
  v_app_id uuid;
  v_action text;
BEGIN
  SELECT status INTO v_prev_status
  FROM public.pharmacies
  WHERE id = p_pharmacy_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PHARMACY_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_prev_status NOT IN ('draft'::public.pharmacy_status, 'needs_correction'::public.pharmacy_status) THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION:%', v_prev_status USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.pharmacy_applications (
    pharmacy_id,
    application_type,
    submitted_by,
    payload_snapshot,
    status
  )
  VALUES (
    p_pharmacy_id,
    'initial_onboarding'::public.application_type,
    p_actor_user_id,
    p_payload,
    'pending_review'::public.pharmacy_status
  )
  RETURNING id INTO v_app_id;

  UPDATE public.pharmacies
  SET status = 'pending_review'::public.pharmacy_status
  WHERE id = p_pharmacy_id;

  v_action := CASE
    WHEN v_prev_status = 'needs_correction'::public.pharmacy_status THEN 'pharmacy.application.resubmitted'
    ELSE 'pharmacy.application.submitted'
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
    p_actor_user_id,
    p_actor_role,
    'pharmacy_applications',
    v_app_id,
    p_pharmacy_id,
    p_ip_hash,
    jsonb_build_object('previousStatus', v_prev_status, 'newStatus', 'pending_review')
  );

  RETURN QUERY SELECT v_app_id, 'pending_review'::public.pharmacy_status, v_prev_status;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_pharmacy_application_atomic(uuid, uuid, text, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_pharmacy_application_atomic(uuid, uuid, text, jsonb, text) TO service_role;

-- ONB-AUD-01: Atomic Super Admin application decision with FOR UPDATE locks & self-approval block
CREATE OR REPLACE FUNCTION public.decide_pharmacy_application_atomic(
  p_application_id uuid,
  p_admin_user_id uuid,
  p_decision public.pharmacy_status,
  p_decision_note text,
  p_ip_hash text
)
RETURNS TABLE (
  application_id uuid,
  pharmacy_id uuid,
  new_status public.pharmacy_status
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_app public.pharmacy_applications%ROWTYPE;
  v_pharmacy_status public.pharmacy_status;
  v_is_member boolean;
  v_action text;
BEGIN
  IF p_decision NOT IN (
    'approved_active'::public.pharmacy_status,
    'needs_correction'::public.pharmacy_status,
    'rejected'::public.pharmacy_status
  ) THEN
    RAISE EXCEPTION 'INVALID_DECISION' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_app
  FROM public.pharmacy_applications
  WHERE id = p_application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'APPLICATION_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_app.submitted_by = p_admin_user_id THEN
    RAISE EXCEPTION 'SELF_APPROVAL_FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.pharmacy_memberships pm
    WHERE pm.pharmacy_id = v_app.pharmacy_id
      AND pm.user_id = p_admin_user_id
      AND pm.is_active = true
      AND pm.effective_to IS NULL
  ) INTO v_is_member;

  IF v_is_member THEN
    RAISE EXCEPTION 'SELF_APPROVAL_FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  IF v_app.status <> 'pending_review'::public.pharmacy_status THEN
    RAISE EXCEPTION 'ALREADY_DECIDED:%', v_app.status USING ERRCODE = 'P0001';
  END IF;

  SELECT status INTO v_pharmacy_status
  FROM public.pharmacies
  WHERE id = v_app.pharmacy_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PHARMACY_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_pharmacy_status NOT IN (
    'pending_review'::public.pharmacy_status,
    're_verification_required'::public.pharmacy_status
  ) THEN
    RAISE EXCEPTION 'INVALID_STATUS_TRANSITION:%', v_pharmacy_status USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.pharmacy_applications
  SET
    status = p_decision,
    reviewed_by = p_admin_user_id,
    reviewed_at = now(),
    decision_note = NULLIF(trim(COALESCE(p_decision_note, '')), '')
  WHERE id = v_app.id;

  UPDATE public.pharmacies
  SET status = p_decision
  WHERE id = v_app.pharmacy_id;

  v_action := CASE p_decision
    WHEN 'approved_active'::public.pharmacy_status THEN 'pharmacy.application.approved'
    WHEN 'needs_correction'::public.pharmacy_status THEN 'pharmacy.application.correction_requested'
    ELSE 'pharmacy.application.rejected'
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
    'pharmacy_applications',
    v_app.id,
    v_app.pharmacy_id,
    p_ip_hash,
    jsonb_build_object('decision', p_decision)
  );

  RETURN QUERY SELECT v_app.id, v_app.pharmacy_id, p_decision;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_pharmacy_application_atomic(uuid, uuid, public.pharmacy_status, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_pharmacy_application_atomic(uuid, uuid, public.pharmacy_status, text, text) TO service_role;
