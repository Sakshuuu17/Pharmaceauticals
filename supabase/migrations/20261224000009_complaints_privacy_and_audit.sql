-- Migration 009: Complaints, DPDP Privacy Requests & Immutable Audit Logs (AUD-2B-05)

CREATE TABLE public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code text NOT NULL UNIQUE,
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  category public.complaint_category NOT NULL,
  description text NOT NULL CHECK (char_length(description) BETWEEN 10 AND 2000),
  reporter_contact_optional text,
  status public.complaint_status NOT NULL DEFAULT 'open',
  assigned_to uuid REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE INDEX idx_complaints_status_created
  ON public.complaints (status, created_at DESC);
CREATE INDEX idx_complaints_pharmacy
  ON public.complaints (pharmacy_id, created_at DESC);

CREATE TABLE public.privacy_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code text NOT NULL UNIQUE,
  requester_type text NOT NULL CHECK (requester_type IN ('pharmacy_user', 'pharmacist', 'public_reporter')),
  target_user_or_assignment_ref uuid,
  request_type public.privacy_request_type NOT NULL,
  status public.privacy_request_status NOT NULL DEFAULT 'open',
  legal_hold_reason text,
  processed_by uuid REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);

CREATE INDEX idx_privacy_requests_status_created
  ON public.privacy_requests (status, created_at DESC);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid, -- nullable / tombstone on DPDP erasure
  actor_role text NOT NULL,
  pharmacy_id uuid REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_pharmacy_created
  ON public.audit_logs (pharmacy_id, created_at DESC);
CREATE INDEX idx_audit_logs_actor_created
  ON public.audit_logs (actor_user_id, created_at DESC);
CREATE INDEX idx_audit_logs_action_created
  ON public.audit_logs (action, created_at DESC);

-- RLS
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- AUD-2B-05: Zero direct anon INSERT on complaints/privacy_requests (must pass through rate-limited API routes)
REVOKE ALL ON public.complaints FROM anon, authenticated;
GRANT SELECT ON public.complaints TO authenticated;

CREATE POLICY complaints_select_admin_or_owner_summary
  ON public.complaints FOR SELECT
  TO authenticated
  USING (
    app_internal.is_reviewer_or_admin()
    OR app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner']::public.pharmacy_member_role[])
  );

REVOKE ALL ON public.privacy_requests FROM anon, authenticated;
GRANT SELECT ON public.privacy_requests TO authenticated;

CREATE POLICY privacy_requests_select_own_or_super_admin
  ON public.privacy_requests FOR SELECT
  TO authenticated
  USING (
    app_internal.is_super_admin()
    OR target_user_or_assignment_ref = auth.uid()
  );

-- Audit logs: append-only; ZERO UPDATE/DELETE for anon, authenticated, and super_admin JWTs
REVOKE ALL ON public.audit_logs FROM anon, authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;

CREATE POLICY audit_logs_select_scoped
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (
    app_internal.is_super_admin()
    OR (
      pharmacy_id IS NOT NULL
      AND app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner','admin']::public.pharmacy_member_role[])
    )
  );
