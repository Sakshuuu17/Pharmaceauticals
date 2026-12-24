# Phase 2D.5 — Security Remediation Implementation Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Phase:** 2D.5 — Security Remediation  
**Date:** December 24, 2026  
**Overall Verdict:** **`PASS`**

---

## 1. Executive Summary
Phase 2D.5 remediates all four Low findings (`DOC-AUD-01`, `DOC-AUD-02`, `PROF-AUD-01`, `PROF-AUD-02`) identified in the Phase 2D.4 independent security audit (`docs/pharmacy-workflows/phase-2d.4-independent-security-audit.md`) using isolated local Supabase (`127.0.0.1:55321` / `55322`). All checks, unit tests, pgTAP tests, Storage HTTP API tests, and HTTP integration tests pass with **0 failed** and **0 skipped** cases.

---

## 2. Preflight Findings
- **Git Baseline:** Branch `main`, `HEAD` at `f836a8d` (`feat(auth): complete authentication and authorization foundation`). All Phase 2D.1–2D.5 work remains local and uncommitted.
- **Local Isolation:** `supabase status` confirmed `linked_project: null`, API `http://127.0.0.1:55321`, DB `127.0.0.1:55322`.
- **Exact Four Findings:**
  1. `DOC-AUD-01`: `revokePromotedDocument` (`src/services/pharmacy/document.service.ts`) performed sequential `pharmacies` update, `documents` update, Storage deletion (without checking `{ error }`), and `audit_logs` insert outside a transaction.
  2. `DOC-AUD-02`: `scripts/test-document-integration.mjs` verified signed URL issuance (`200`, `token=`, `expiresIn: 300`) without fetching the actual signed URL.
  3. `PROF-AUD-01`: `scripts/test-profile-and-concurrency.mjs` created an unconfirmed user without issuing a real HTTP request to a protected onboarding/profile route.
  4. `PROF-AUD-02`: `requestLegalIdentityReverification` (`src/services/pharmacy/profile.service.ts`) performed sequential `pharmacy_applications` insert + `pharmacies` update + `recordAuditEvent`, allowing concurrent owner requests to race and potentially insert duplicate `re_verification` rows.

---

## 3. Root Cause Analysis & Fixes Implemented

### 3.1 `DOC-AUD-01` — Reliable Two-Phase Document Revocation
- **Root Cause:** PostgreSQL and Supabase Storage are separate services; sequential JS calls did not check Storage deletion errors, lacked row locking, and could leave `documents.review_status = 'revoked'` or `audit_logs` inconsistent if Storage removal or audit insertion failed.
- **Architecture & Recovery Behavior:**
  - Added `storage_deleted_at timestamptz` to `public.documents` and two `SECURITY DEFINER` `service_role`-only RPCs in `supabase/migrations/20261224000013_atomic_revocation_and_reverification.sql`:
    - `begin_revoke_promoted_document_atomic(...)`: Locks `public.documents` `FOR UPDATE`, immediately sets `pharmacies.storefront_image_doc_id = NULL` to stop public exposure, marks `review_status = 'revoked'`, `is_deleted = true`, `storage_deleted_at = NULL`, and writes `document.revocation.initiated` in `audit_logs`. Raises `409 ALREADY_REVOKED` if already completed (`storage_deleted_at IS NOT NULL`), while allowing safe retry if a prior Storage delete failed (`storage_deleted_at IS NULL`).
    - Idempotent Storage deletion (`admin.storage.from('public_media').remove([objectPath])`): Throws `502 STORAGE_DELETE_FAILED` if Storage fails—never falsely claiming revocation succeeded.
    - `complete_revoke_promoted_document_atomic(...)`: Locks `public.documents` `FOR UPDATE`, sets `storage_deleted_at = now()`, and writes `document.revoked` in `audit_logs` atomically.
  - Note: PostgreSQL transactions cannot atomically roll back Supabase Storage; this two-phase protocol guarantees DB + audit consistency and retry-safe Storage cleanup.

### 3.2 `DOC-AUD-02` — Signed URL End-to-End Integration Test
- Enhanced `scripts/test-document-integration.mjs` to:
  - Fetch the actual `signedJson.signedUrl` returned by `GET /api/v1/pharmacy/documents/[id]/signed-url` and assert HTTP `200` + `%PDF-1.4` body.
  - Verify tampered token rejection (`!== 200`), malformed document ID (`400`), nonexistent UUID (`404`), cross-tenant denial (`403`), and that deleting the underlying `private_docs` object prevents retrieval via the previously issued signed URL (`!== 200`).
  - Verify `public_media` object is readable (`200`) before revocation and inaccessible (`!== 200`) after concurrent `[200, 409]` revocation and repeated `409` check.

### 3.3 `PROF-AUD-01` — Unverified Applicant HTTP Integration Test
- Enhanced `scripts/test-profile-and-concurrency.mjs` to authenticate a user, clear `auth.users.email_confirmed_at` (`NULL`) in local `supabase_db_pharmasite-local` (verified via `admin.auth.admin.getUserById`), and send a real HTTP `POST /api/v1/pharmacy/onboarding/draft`:
  - Rejected with HTTP `403` (`EMAIL_NOT_VERIFIED`).
  - Confirmed `0` rows created in `public.pharmacies`.
  - Confirmed that after setting `email_confirm: true`, the same user succeeds with HTTP `201`.

### 3.4 `PROF-AUD-02` — Atomic Legal Identity Re-verification
- **Root Cause:** `requestLegalIdentityReverification` performed non-atomic insert/update/audit calls without a `FOR UPDATE` lock on `public.pharmacies`, risking duplicate `re_verification` applications under concurrent `owner` requests.
- **Fix:** Added `request_legal_reverification_atomic(...)` (`SECURITY DEFINER`, `search_path = public, auth`, `service_role`-only) in Migration 013, locking `public.pharmacies` `FOR UPDATE`, enforcing `status = 'approved_active'`, inserting `pharmacy_applications` (`re_verification`, `pending_review`), updating `pharmacies.status = 're_verification_required'`, and inserting `audit_logs` in one transaction. Verified via `Promise.all` concurrency test (`[201, 409]`, `1` application row) in `scripts/test-profile-and-concurrency.mjs`.

---

## 4. Files Modified & Created
- **Created:**
  - `supabase/migrations/20261224000013_atomic_revocation_and_reverification.sql`
  - `docs/pharmacy-workflows/phase-2d.5-implementation-report.md`
  - `docs/pharmacy-workflows/phase-2d.5-findings-closure-matrix.md`
- **Modified:**
  - `src/services/pharmacy/document.service.ts` (`revokePromotedDocument` two-phase protocol + `RevocationDeps`)
  - `src/services/pharmacy/profile.service.ts` (`requestLegalIdentityReverification` using `request_legal_reverification_atomic`)
  - `src/types/database.ts` (regenerated from local DB)
  - `scripts/test-document-unit.mjs` (added `revokePromotedDocument` success/storage-failure/retry/DB-failure/audit-failure unit tests)
  - `scripts/test-document-integration.mjs` (added signed URL fetch/tamper/invalid-ID/deletion tests & concurrent/repeated revocation + public URL removal checks)
  - `scripts/test-profile-and-concurrency.mjs` (added `PROF-AUD-01` unverified applicant HTTP test & `PROF-AUD-02` concurrent re-verification test)

---

## 5. Security, RPC Grants & Full Test Results

Verified directly in `supabase_db_pharmasite-local`:
- `begin_revoke_promoted_document_atomic`, `complete_revoke_promoted_document_atomic`, `request_legal_reverification_atomic`: `owner = postgres`, `prosecdef = t`, `proconfig = {"search_path=public, auth"}`, `EXECUTE` granted only to `service_role` and `postgres`.

| Check | Command / Scope | Result |
| --- | --- | --- |
| Format & Lint & Typecheck | `npm run format:check && npm run lint && npm run typecheck` | **PASS** (`0`) |
| Migration Validator | `node scripts/validate-migrations.mjs` | **PASS** (`13` migrations, `20/20` RLS tables) |
| Unit & Guard Suites | `test-document-unit.mjs`, `test-auth-unit.mjs`, `test-guards.mjs`, `test-onboarding-unit.mjs` | **PASS** (`17/17`) |
| Production Webpack Build | `npx next build --webpack` | **PASS** (`0`) |
| Secret Scan | `grep -rnE` on `src/`, `scripts/`, `supabase/migrations/`, `supabase/tests/`, `supabase/seed.sql` | **PASS** (`0` secrets) |
| pgTAP Suite | `supabase test db` | **PASS** (`33/33`) |
| Storage HTTP API | `node scripts/test-storage-http-api.mjs` | **PASS** (`6/6`) |
| Document Integration | `node --test scripts/test-document-integration.mjs` | **PASS** (`1/1`) |
| Profile & Concurrency | `node --test scripts/test-profile-and-concurrency.mjs` | **PASS** (`1/1`) |
| Auth & Onboarding Integration | `node --test scripts/test-auth-integration.mjs scripts/test-onboarding-integration.mjs` | **PASS** (`7/7`) |

---

## 6. Failed Commands & Explanations During Remediation
1. **First run of `test-profile-and-concurrency.mjs` (`201 !== 403`):** `admin.auth.admin.updateUserById(id, { email_confirm: false })` did not clear `email_confirmed_at` in GoTrue. Fixed the test setup to clear `auth.users.email_confirmed_at = NULL` directly in local DB and assert `getUserById` returns `null` before the HTTP call.
2. **Second run of `test-profile-and-concurrency.mjs` (`[500, 500] !== [201, 409]`):** `request_legal_reverification_atomic` in Migration 013 cast `'pending_review'::public.application_status`, whereas `pharmacy_applications.status` uses `public.pharmacy_status` (a genuine SQL defect caught by the new test). Fixed Migration 013 to cast `'re_verification'::public.application_type` and `'pending_review'::public.pharmacy_status`, reset local DB, and re-ran — passed `[201, 409]`.

---

## 7. External Dependencies & Production Safety
- **External Production Dependencies (Unchanged):** Production `MalwareScanner` AV integration and distributed Upstash Redis + Vercel WAF rate limiting.
- **Production Safety:** Zero production Supabase connections, zero migrations on production, zero Vercel deployments, and zero Git commits/pushes occurred.
- **Next Step:** Ready for **Phase 2D.5.1** independent re-audit upon explicit user approval.
