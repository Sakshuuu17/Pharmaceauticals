-- Migration 005: Pharmacy Applications & Drug Licences

CREATE TABLE public.pharmacy_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  application_type public.application_type NOT NULL,
  submitted_by uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  payload_snapshot jsonb NOT NULL,
  status public.pharmacy_status NOT NULL DEFAULT 'pending_review',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  decision_note text
);

CREATE INDEX idx_pharmacy_applications_status
  ON public.pharmacy_applications (status, submitted_at DESC);
CREATE INDEX idx_pharmacy_applications_pharmacy
  ON public.pharmacy_applications (pharmacy_id, submitted_at DESC);

CREATE TABLE public.pharmacy_licences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id) ON DELETE RESTRICT,
  form_type public.licence_form_type NOT NULL,
  licence_number text NOT NULL,
  licence_holder_name text NOT NULL,
  issued_on date NOT NULL,
  retention_due_on date NOT NULL,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  document_id uuid NOT NULL,
  verified_by uuid REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  verified_at timestamptz,
  is_current boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (pharmacy_id, id),
  CHECK (retention_due_on >= issued_on),
  -- AUD-DB-03: Composite FK guarantees licence scan belongs to the same pharmacy
  CONSTRAINT fk_licences_document_same_pharmacy
    FOREIGN KEY (pharmacy_id, document_id)
    REFERENCES public.documents(pharmacy_id, id)
    ON DELETE RESTRICT
);

-- Non-unique index allows flagging duplicate licence numbers for Super Admin review
CREATE INDEX idx_pharmacy_licences_number_lower
  ON public.pharmacy_licences (lower(licence_number));
CREATE INDEX idx_pharmacy_licences_pharmacy_current
  ON public.pharmacy_licences (pharmacy_id, is_current);

ALTER TABLE public.pharmacy_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacy_licences ENABLE ROW LEVEL SECURITY;

-- Applications: member can read/insert own; cannot self-approve
REVOKE ALL ON public.pharmacy_applications FROM anon, authenticated;
GRANT SELECT, INSERT ON public.pharmacy_applications TO authenticated;

CREATE POLICY applications_select_member_or_admin
  ON public.pharmacy_applications FOR SELECT
  TO authenticated
  USING (
    app_internal.is_pharmacy_member(pharmacy_id)
    OR app_internal.is_reviewer_or_admin()
  );

CREATE POLICY applications_insert_member
  ON public.pharmacy_applications FOR INSERT
  TO authenticated
  WITH CHECK (
    app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner','admin']::public.pharmacy_member_role[])
    AND submitted_by = auth.uid()
    AND status = 'pending_review'::public.pharmacy_status
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
  );

-- Licences: member can read & submit pending; AUD-2B-01 prevents client setting verification_status='verified'
REVOKE ALL ON public.pharmacy_licences FROM anon, authenticated;
GRANT SELECT, INSERT ON public.pharmacy_licences TO authenticated;

CREATE POLICY licences_select_member_or_admin
  ON public.pharmacy_licences FOR SELECT
  TO authenticated
  USING (
    app_internal.is_pharmacy_member(pharmacy_id)
    OR app_internal.is_reviewer_or_admin()
  );

CREATE POLICY licences_insert_pending_member
  ON public.pharmacy_licences FOR INSERT
  TO authenticated
  WITH CHECK (
    app_internal.is_pharmacy_member(pharmacy_id, ARRAY['owner','admin']::public.pharmacy_member_role[])
    AND verification_status = 'pending'::public.verification_status
    AND verified_by IS NULL
    AND verified_at IS NULL
  );
