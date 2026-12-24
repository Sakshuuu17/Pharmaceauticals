-- PharmaSite Phase 2B.2.2 — Comprehensive PostgreSQL / RLS / Storage Security Verification Tests
-- Covers: structural privileges, JWT-impersonated tenant isolation, composite FKs,
-- pharmacist_registry & conflict summary auth, platform_settings actor spoofing,
-- duplicate UPPC rules, atomic stock publication + audit rollback, and Storage isolation.
-- Note: Live execution requires local Docker + PostgreSQL (`supabase test db`).

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap;
SELECT plan(44);

-- =========================================================================
-- A. Structural & Privilege Checks (1–7)
-- =========================================================================
SELECT is(
  (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity = true),
  20,
  'All 20 public tables have RLS enabled'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.stock_publication_snapshots', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.stock_snapshot_items', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.pharmacies', 'SELECT'),
  'AUD-2B-02: anon has zero direct SELECT on base pharmacies or snapshot tables'
);

SELECT ok(
  NOT has_table_privilege('anon', 'public.complaints', 'INSERT')
  AND NOT has_table_privilege('anon', 'public.privacy_requests', 'INSERT'),
  'AUD-2B-05: anon cannot directly INSERT into complaints or privacy_requests'
);

SELECT ok(
  NOT has_column_privilege('authenticated', 'public.pharmacies', 'status', 'UPDATE')
  AND NOT has_column_privilege('authenticated', 'public.pharmacy_licences', 'verification_status', 'UPDATE')
  AND NOT has_column_privilege('authenticated', 'public.pharmacy_pharmacist_assignments', 'verification_status', 'UPDATE'),
  'AUD-2B-01: authenticated cannot UPDATE protected status/verification columns'
);

SELECT ok(
  NOT has_function_privilege('anon', 'app_internal.is_super_admin()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'app_internal.is_pharmacy_member(uuid, public.pharmacy_member_role[])', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'public.publish_stock_snapshot(uuid)', 'EXECUTE'),
  'SQL-AUD-02: anon has zero EXECUTE on internal helpers or publish_stock_snapshot'
);

SELECT ok(
  NOT has_table_privilege('authenticated', 'public.audit_logs', 'UPDATE')
  AND NOT has_table_privilege('authenticated', 'public.audit_logs', 'DELETE'),
  'Audit logs are immutable for authenticated users'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'public_pharmacy_profiles' AND column_name = 'legal_name'
  )
  AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'public_pharmacy_licences' AND column_name IN ('issued_on', 'retention_due_on')
  ),
  'SQL-AUD-01: legal_name, issued_on, retention_due_on omitted from public views'
);

-- =========================================================================
-- B. Deterministic Fictional Fixtures & Trigger Verification (8–9)
-- =========================================================================
INSERT INTO auth.users (id, email) VALUES
  ('10000000-0000-4000-8000-000000000001', 'owner-a@demo.invalid'),
  ('10000000-0000-4000-8000-000000000002', 'owner-b@demo.invalid'),
  ('10000000-0000-4000-8000-000000000003', 'reviewer@demo.invalid'),
  ('10000000-0000-4000-8000-000000000004', 'superadmin@demo.invalid')
ON CONFLICT (id) DO NOTHING;

SELECT is(
  (SELECT count(*)::int FROM public.user_profiles WHERE id IN (
    '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000004'
  )),
  4,
  'SQL-AUD-06: handle_new_user trigger created user_profiles for all test auth users'
);

INSERT INTO public.user_roles (user_id, role) VALUES
  ('10000000-0000-4000-8000-000000000003', 'support_reviewer'),
  ('10000000-0000-4000-8000-000000000004', 'super_admin')
ON CONFLICT DO NOTHING;

INSERT INTO public.pharmacy_memberships (pharmacy_id, user_id, member_role) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '10000000-0000-4000-8000-000000000001', 'owner'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '10000000-0000-4000-8000-000000000002', 'owner')
ON CONFLICT DO NOTHING;

INSERT INTO public.pharmacist_registry (normalized_uppc_no, registry_status)
VALUES ('uppc-demo-900001', 'verified')
ON CONFLICT DO NOTHING;

INSERT INTO public.pharmacies (
  id, slug, legal_name, display_name, pharmacy_type, status,
  address_line, district, city, pincode
) VALUES (
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'demo-paused-pharmacy',
  'Demo Paused [FICTIONAL]',
  'Demo Paused [FICTIONAL]',
  'retail',
  'temporarily_unpublished',
  '99 Demo Road',
  'Lucknow',
  'Lucknow',
  '226001'
) ON CONFLICT (id) DO NOTHING;

SELECT is(
  (SELECT count(*)::int FROM public.public_pharmacy_profiles WHERE id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  0,
  'SQL-AUD-01: temporarily_unpublished pharmacy is hidden from public_pharmacy_profiles'
);

-- =========================================================================
-- C. Pharmacy A Owner Isolation, Stock Publish & Conflict Auth (10–18)
-- =========================================================================
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

SELECT is(
  (SELECT count(*)::int FROM public.pharmacies WHERE id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  0,
  'Tenant isolation: Pharmacy A owner sees 0 rows for Pharmacy B'
);

SELECT throws_ok(
  $$UPDATE public.pharmacies SET status = 'suspended' WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  '42501',
  NULL,
  'AUD-2B-01: Pharmacy A owner cannot UPDATE pharmacies.status'
);

SELECT throws_ok(
  $$SELECT public.publish_stock_snapshot('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$$,
  NULL,
  NULL,
  'Cross-tenant publish_stock_snapshot(Pharmacy B) is rejected'
);

SELECT lives_ok(
  $$SELECT public.publish_stock_snapshot('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')$$,
  'Authorized publish_stock_snapshot(Pharmacy A) succeeds'
);

SELECT is(
  (SELECT count(*)::int FROM public.audit_logs
   WHERE pharmacy_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND action = 'stock.published'),
  1,
  'SQL-AUD-04: Atomic stock.published audit log row created'
);

SELECT is(
  (SELECT count(*)::int FROM public.pharmacist_registry),
  0,
  'SQL-AUD-03: Pharmacy owner sees 0 rows in pharmacist_registry'
);

INSERT INTO public.pharmacy_pharmacist_assignments (
  id, pharmacy_id, full_name, qualification, uppc_registration_no
) VALUES (
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'Demo Pharmacist One [FICTIONAL]',
  'B.Pharm',
  'UPPC-DEMO-900001'
);

SELECT throws_ok(
  $$INSERT INTO public.pharmacy_pharmacist_assignments (pharmacy_id, full_name, qualification, uppc_registration_no)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Dup', 'D.Pharm', 'uppc-demo-900001')$$,
  '23505',
  NULL,
  'Duplicate active UPPC inside same pharmacy is rejected'
);

-- Task 1: pharmacy_owner cannot invoke get_assignment_conflict_summary
SELECT throws_ok(
  $$SELECT * FROM public.get_assignment_conflict_summary('dddddddd-dddd-4ddd-8ddd-dddddddddddd')$$,
  'P0001',
  'Forbidden',
  'Task 1: pharmacy_owner cannot call get_assignment_conflict_summary'
);

-- =========================================================================
-- D. Audit Failure Rollback Test (18–21) — Valid In-Transaction Function
-- =========================================================================
RESET ROLE;
SELECT set_config(
  'test.prev_published_at',
  COALESCE((SELECT last_stock_published_at::text FROM public.pharmacies WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ''),
  true
);

CREATE OR REPLACE FUNCTION public._test_fail_stock_audit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.action = 'stock.published' THEN
    RAISE EXCEPTION 'Test-only audit failure' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_test_fail_stock_audit
  BEFORE INSERT ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public._test_fail_stock_audit();

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

SELECT throws_ok(
  $$SELECT public.publish_stock_snapshot('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')$$,
  'P0001',
  'Test-only audit failure',
  'Task 3: publish_stock_snapshot fails when audit_logs insert fails'
);

RESET ROLE;
DROP TRIGGER trg_test_fail_stock_audit ON public.audit_logs;
DROP FUNCTION public._test_fail_stock_audit();

SELECT is(
  (SELECT count(*)::int FROM public.stock_publication_snapshots WHERE pharmacy_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  1,
  'Task 3: Failed audit insert rolled back new snapshot (still only 1 snapshot)'
);

SELECT is(
  (SELECT last_stock_published_at::text FROM public.pharmacies WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  current_setting('test.prev_published_at'),
  'Task 3: Failed audit insert did not advance pharmacies.last_stock_published_at'
);

SELECT is(
  (SELECT count(*)::int FROM public.audit_logs WHERE pharmacy_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND action = 'stock.published'),
  1,
  'Task 3: Failed publish left zero extra audit rows'
);

-- =========================================================================
-- E. Support Reviewer & Super Admin + Platform Settings Spoof (22–26)
-- =========================================================================
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000003","role":"authenticated"}', true);

SELECT is(
  (SELECT count(*)::int FROM public.pharmacist_registry),
  0,
  'SQL-AUD-03: support_reviewer sees 0 rows in pharmacist_registry'
);

SELECT ok(
  EXISTS (SELECT 1 FROM public.get_assignment_conflict_summary('dddddddd-dddd-4ddd-8ddd-dddddddddddd')),
  'SQL-AUD-03: support_reviewer can call scoped get_assignment_conflict_summary'
);

-- Super Admin
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000004","role":"authenticated"}', true);

SELECT is(
  (SELECT count(*)::int FROM public.pharmacist_registry),
  1,
  'SQL-AUD-03: super_admin can read pharmacist_registry'
);

-- Task 2: Actor spoofing rejected; legitimate auth.uid() update succeeds
SELECT throws_ok(
  $$UPDATE public.platform_settings SET updated_by = '10000000-0000-4000-8000-000000000001' WHERE key = 'stale_stock_days'$$,
  '42501',
  NULL,
  'Task 2: super_admin cannot spoof platform_settings.updated_by to another UUID'
);

SELECT lives_ok(
  $$UPDATE public.platform_settings SET value = '7'::jsonb, updated_by = '10000000-0000-4000-8000-000000000004' WHERE key = 'stale_stock_days'$$,
  'Task 2: super_admin update with updated_by = auth.uid() succeeds'
);

-- =========================================================================
-- F. Composite FK & Storage Security Tests (27–33)
-- =========================================================================
RESET ROLE;
INSERT INTO public.documents (
  id, pharmacy_id, bucket, object_path, doc_category, mime_type, size_bytes, uploaded_by
) VALUES (
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'private_docs',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/licence_scan/test-b.pdf',
  'licence_scan',
  'application/pdf',
  1024,
  '10000000-0000-4000-8000-000000000002'
);

SELECT throws_ok(
  $$INSERT INTO public.pharmacy_licences (pharmacy_id, form_type, licence_number, licence_holder_name, issued_on, retention_due_on, document_id)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'form_20', 'UP/DEMO/1', 'Demo', '2025-01-01', '2030-01-01', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')$$,
  '23503',
  NULL,
  'AUD-DB-03: Cross-tenant document_id fails composite FK with 23503'
);

-- Seed Pharmacy B Storage object as owner B
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
INSERT INTO storage.objects (bucket_id, name)
VALUES ('private_docs', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/licence_scan/test-b.pdf');

-- Switch to Pharmacy A owner: test positive upload, positive own read, negative cross-tenant read/upload, malformed UUID, public_media block
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

SELECT lives_ok(
  $$INSERT INTO storage.objects (bucket_id, name) VALUES ('private_docs', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/licence_scan/test-a.pdf')$$,
  'Task 4: Pharmacy A owner can upload to own private_docs prefix'
);

SELECT is(
  (SELECT count(*)::int FROM storage.objects WHERE bucket_id = 'private_docs' AND name = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/licence_scan/test-a.pdf'),
  1,
  'Task 4: Pharmacy A owner can read own private_docs object'
);

SELECT is(
  (SELECT count(*)::int FROM storage.objects WHERE bucket_id = 'private_docs' AND name = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/licence_scan/test-b.pdf'),
  0,
  'Task 4: Pharmacy A owner cannot read Pharmacy B private_docs object'
);

SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name) VALUES ('private_docs', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/licence_scan/evil.pdf')$$,
  '42501',
  NULL,
  'Task 4: Pharmacy A owner cannot upload into Pharmacy B private_docs prefix'
);

SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name) VALUES ('private_docs', 'not-a-valid-uuid-at-all-36-chars-xx/test.pdf')$$,
  '42501',
  NULL,
  'SQL-AUD-04b: Malformed 36-char Storage path fails closed with 42501'
);

SELECT throws_ok(
  $$INSERT INTO storage.objects (bucket_id, name) VALUES ('public_media', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/photo.jpg')$$,
  '42501',
  NULL,
  'AUD-2B-07: Direct authenticated INSERT into public_media fails with 42501'
);

-- =========================================================================
-- G. Migration 015: Single-Pharmacy View Revocation & Storefront RPC (34–44)
-- =========================================================================
RESET ROLE;

SELECT ok(
  NOT has_table_privilege('anon', 'public.public_pharmacy_profiles', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.public_pharmacy_profiles', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.public_pharmacy_slug_redirects', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.public_pharmacy_slug_redirects', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.public_pharmacy_licences', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.public_pharmacy_licences', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.public_pharmacy_pharmacists', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.public_pharmacy_pharmacists', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.public_published_stock', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'public.public_published_stock', 'SELECT'),
  'M015: anon and authenticated have zero SELECT privileges on all five public_* views'
);

SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT 1 FROM public.public_pharmacy_profiles LIMIT 1$$,
  '42501',
  NULL,
  'M015: anon SELECT on public_pharmacy_profiles fails with 42501'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT throws_ok(
  $$SELECT 1 FROM public.public_published_stock LIMIT 1$$,
  '42501',
  NULL,
  'M015: authenticated SELECT on public_published_stock fails with 42501'
);

RESET ROLE;
SELECT ok(
  NOT has_function_privilege('anon', 'public.get_configured_storefront()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.get_configured_storefront()', 'EXECUTE')
  AND has_function_privilege('service_role', 'public.get_configured_storefront()', 'EXECUTE'),
  'M015: get_configured_storefront() EXECUTE granted strictly to service_role'
);

SET LOCAL ROLE anon;
SELECT throws_ok(
  $$SELECT * FROM public.get_configured_storefront()$$,
  '42501',
  NULL,
  'M015: anon cannot execute get_configured_storefront()'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
SELECT throws_ok(
  $$SELECT * FROM public.get_configured_storefront()$$,
  '42501',
  NULL,
  'M015: authenticated cannot execute get_configured_storefront()'
);

SET LOCAL ROLE anon;
SELECT is(
  (SELECT count(*)::int FROM public.platform_settings WHERE key IN ('client_pharmacy_slug', 'public_stock_enabled')),
  0,
  'M015: private platform_settings keys are hidden from anon'
);

RESET ROLE;
UPDATE public.platform_settings
SET value = 'null'::jsonb
WHERE key = 'client_pharmacy_slug';

SET LOCAL ROLE service_role;
SELECT is(
  (SELECT count(*)::int FROM public.get_configured_storefront()),
  0,
  'M015: null/unconfigured client_pharmacy_slug returns 0 rows safely'
);

RESET ROLE;
UPDATE public.platform_settings
SET value = '"demo-awadh-medical-lucknow"'::jsonb
WHERE key = 'client_pharmacy_slug';

SET LOCAL ROLE service_role;
SELECT is(
  (SELECT count(*)::int FROM public.get_configured_storefront() WHERE slug = 'demo-awadh-medical-lucknow'),
  1,
  'M015: service_role receives only configured approved_active pharmacy'
);

RESET ROLE;
SELECT ok(
  pg_get_function_result('public.get_configured_storefront()'::regprocedure) NOT LIKE '%legal_name%'
  AND pg_get_function_result('public.get_configured_storefront()'::regprocedure) NOT LIKE '%issued_on%'
  AND pg_get_function_result('public.get_configured_storefront()'::regprocedure) NOT LIKE '%retention_due_on%'
  AND pg_get_function_result('public.get_configured_storefront()'::regprocedure) NOT LIKE '%object_path%',
  'M015: get_configured_storefront() return signature excludes private/legal/storage columns'
);

UPDATE public.platform_settings
SET value = (SELECT to_jsonb(slug) FROM public.pharmacies WHERE id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc')
WHERE key = 'client_pharmacy_slug';

SET LOCAL ROLE service_role;
SELECT is(
  (SELECT count(*)::int FROM public.get_configured_storefront()),
  0,
  'M015: inactive/unpublished configured pharmacy returns 0 rows'
);

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
