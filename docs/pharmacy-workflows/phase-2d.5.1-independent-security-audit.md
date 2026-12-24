# Phase 2D.5.1 — Independent Security & Functional Re-Audit Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Audit Type:** Strictly Read-Only Independent Principal Security Re-Audit  
**Date:** December 24, 2026  
**Overall Verdict:** **`CONDITIONAL PASS`**

---

## 1. Executive Summary & Overall Verdict

**Verdict: `CONDITIONAL PASS`**

Independent verification confirms that Phase 2D.5 resolved all four Phase 2D.4 Low findings (**`DOC-AUD-01`**, **`DOC-AUD-02`**, **`PROF-AUD-01`**, **`PROF-AUD-02`**) with **0 Critical, 0 High, 0 Medium, and 0 unresolved Low** application or SQL defects. A **`CONDITIONAL PASS`** verdict is assigned (rather than unconditional `PASS`) solely because **external production dependencies** remain unintegrated in local development:
1. Production `MalwareScanner` antivirus engine (`defaultMalwareScanner` returns `scan_unavailable`, keeping uploads quarantined in `pending_scan`).
2. Distributed rate limiter (Upstash Redis + Vercel WAF) replacing `createLocalDevRateLimiter()`.

---

## 2. Scope, Exclusions & Git/Environment Integrity

- **Git Baseline:** Branch `main`, `HEAD` at `f836a8d` (`feat(auth): complete authentication and authorization foundation`). All Phase 2D.1–2D.5 files are local and uncommitted; zero commits or pushes occurred.
- **Local Isolation:** `supabase status` confirmed `linked_project: null`, API `http://127.0.0.1:55321`, DB `127.0.0.1:55322` (`supabase_db_pharmasite-local`). Production Supabase (`flqlisjpwtfgykqnffrf.supabase.co`) was untouched.
- **Exclusions:** Production AV scanning, distributed Redis rate limiting, and Vercel deployment runtime were not tested because they are external production dependencies.

---

## 3. Source Files & Database Objects Reviewed

- **SQL Migrations:** `20261224000004_documents_and_storage_links.sql`, `20261224000005_applications_and_licences.sql`, `20261224000010_public_views_and_storage_buckets.sql`, `20261224000012_document_lifecycle_and_review.sql`, `20261224000013_atomic_revocation_and_reverification.sql`.
- **Services & Guards:** `src/services/pharmacy/document.service.ts`, `src/services/pharmacy/profile.service.ts`, `src/lib/auth/guards.ts`, `src/lib/security/file-validation.ts`, `src/lib/security/malware-scanner.ts`.
- **Routes:** `src/app/api/v1/admin/documents/[id]/promote/route.ts`, `src/app/api/v1/pharmacy/documents/[id]/signed-url/route.ts`, `src/app/api/v1/admin/documents/[id]/signed-url/route.ts`, `src/app/api/v1/pharmacy/reverification/route.ts`.
- **Tests:** `scripts/test-document-unit.mjs`, `scripts/test-document-integration.mjs`, `scripts/test-storage-http-api.mjs`, `scripts/test-profile-and-concurrency.mjs`.

---

## 4. RPC Security Verification (Live PostgreSQL Inspection)

Inspected `pg_proc` and `information_schema.routine_privileges` in `supabase_db_pharmasite-local`:

| Function | Owner | `SECURITY DEFINER` | `search_path` | Effective `EXECUTE` Grants |
| --- | --- | :---: | --- | --- |
| `begin_revoke_promoted_document_atomic` | `postgres` | `t` | `public, auth` | `postgres`, `service_role` only |
| `complete_revoke_promoted_document_atomic` | `postgres` | `t` | `public, auth` | `postgres`, `service_role` only |
| `request_legal_reverification_atomic` | `postgres` | `t` | `public, auth` | `postgres`, `service_role` only |
| `review_document_atomic` | `postgres` | `t` | `public, auth` | `postgres`, `service_role` only |
| `promote_storefront_document_atomic` | `postgres` | `t` | `public, auth` | `postgres`, `service_role` only |

**Runtime Privilege Denial Test:** Executed `SET LOCAL ROLE authenticated; SELECT public.begin_revoke_promoted_document_atomic(...)` and `SET LOCAL ROLE anon; SELECT public.request_legal_reverification_atomic(...)` in `psql` — both failed immediately with `ERROR: permission denied for function ...`.

---

## 5. Independent Finding Verification

### 5.1 `DOC-AUD-01` — Public Document Revocation (**RESOLVED**)
- **Public Storage URL Probe Across Stages:**
  1. **Before revocation:** `GET /storage/v1/object/public/public_media/<path>` returned **`200`**.
  2. **Unauthorized callers:** Pharmacy `owner` (`403`) and `support_reviewer` (`403`) were denied on `DELETE /api/v1/admin/documents/[id]/promote`.
  3. **Immediately after `begin_revoke_promoted_document_atomic` (simulated Storage deletion failure):** `pharmacies.storefront_image_doc_id` became `NULL`, `documents.review_status = 'revoked'`, `is_deleted = true`, `storage_deleted_at = NULL`, and `document.revocation.initiated` was logged. **Honest Storage finding:** while `storage_deleted_at IS NULL`, direct `GET` on the `public_media` URL still returned **`200`** because PostgreSQL transactions cannot delete Supabase Storage objects; however, the API returns `502 STORAGE_DELETE_FAILED` (never falsely returning `200`) and `storage_deleted_at IS NULL` accurately tracks the incomplete cleanup.
  4. **After retry (`DELETE /promote`):** Returned **`200`**, set `storage_deleted_at` timestamp, logged `document.revoked`, and `GET` on the `public_media` URL returned **`400`** (inaccessible).
  5. **Repeated / concurrent revocation:** Repeated `DELETE` returned **`409`**, and concurrent `Promise.all` returned **`[200, 409]`**.

### 5.2 `DOC-AUD-02` — Signed URL End-to-End Security (**RESOLVED**)
- **API Issuance & Fetch:** `GET /api/v1/pharmacy/documents/[id]/signed-url` returned `200` (`expiresIn: 300`); fetching the returned URL returned `200` with `%PDF-1.4` bytes.
- **Tampering & Invalid IDs:** Tampered token returned non-200; malformed ID returned `400`; nonexistent UUID returned `404`; cross-tenant caller returned `403`; deleted `private_docs` object returned non-200 on previously issued signed URL.
- **Mandatory Short-Lived Expiry Test:** Using local Storage (`createSignedUrl(..., 1)`): before expiry `GET` returned **`200`**; after waiting `2.2s`, `GET` on the exact same URL returned **`400`** (also confirmed by `test-storage-http-api.mjs` Check 6).

### 5.3 `PROF-AUD-01` — Unverified Applicant HTTP Authorization (**RESOLVED**)
- Authenticated user with `auth.users.email_confirmed_at = NULL` (verified via `admin.auth.admin.getUserById`) sent `POST /api/v1/pharmacy/onboarding/draft`:
  - Rejected with **`403 EMAIL_NOT_VERIFIED`** (no internal stack trace/secrets exposed).
  - `0` rows created in `pharmacies`.
  - After email confirmation, the same user succeeded with **`201`**.

### 5.4 `PROF-AUD-02` — Atomic Legal-Identity Reverification (**RESOLVED**)
- `request_legal_reverification_atomic` locks `public.pharmacies` `FOR UPDATE`, enforces `status = 'approved_active'`, inserts `pharmacy_applications` (`re_verification`, `pending_review`), updates `pharmacies.status = 're_verification_required'`, and writes `audit_logs` in one transaction.
- Concurrent `owner` `Promise.all` requests returned **`[201, 409]`** with exactly `1` `re_verification` application row; `admin` and `staff` callers received `403`.

---

## 6. New Findings
**None.** Zero new Critical, High, Medium, or Low vulnerabilities were introduced by Phase 2D.5.

---

## 7. Independent Test Execution Summary (0 Failed, 0 Skipped)

| Check | Command | Exit | Result |
| --- | --- | :---: | --- |
| Format, Lint, Typecheck | `npm run format:check && npm run lint && npm run typecheck` | `0` | **PASS** |
| Migration Validator | `node scripts/validate-migrations.mjs` | `0` | **PASS** (`13` migrations, `20/20` RLS tables) |
| Unit & Guard Suites | `node --import ./scripts/register-test-hooks.mjs --test scripts/test-document-unit.mjs scripts/test-auth-unit.mjs scripts/test-guards.mjs scripts/test-onboarding-unit.mjs` | `0` | **PASS** (`17/17`) |
| Production Webpack Build | `npx next build --webpack` | `0` | **PASS** |
| Secret Scan | `grep -rnE ... src/ scripts/ supabase/migrations/ supabase/tests/ supabase/seed.sql` | `0` | **PASS** (`NO_SECRETS_FOUND`) |
| pgTAP Suite | `supabase test db` | `0` | **PASS** (`33/33`) |
| Storage HTTP API | `node scripts/test-storage-http-api.mjs` | `0` | **PASS** (`6/6`) |
| Document Integration | `node --test scripts/test-document-integration.mjs` | `0` | **PASS** (`1/1`) |
| Profile & Concurrency | `node --test scripts/test-profile-and-concurrency.mjs` | `0` | **PASS** (`1/1`) |
| Auth & Onboarding Integration | `node --test scripts/test-auth-integration.mjs scripts/test-onboarding-integration.mjs` | `0` | **PASS** (`7/7`) |

---

## 8. Remaining External Dependencies & Production-Readiness Blockers
1. **Antivirus / Malware Scanner (`MalwareScanner`):** Must integrate production AV scanning before enabling `public_media` promotion in production.
2. **Distributed Rate Limiter:** Must replace `createLocalDevRateLimiter()` with Upstash Redis + Vercel WAF before production deployment.
3. **Legal/Compliance Disclaimer:** Platform document review confirms completeness only and does not constitute government or UP FSDA approval.

---

## 9. Recommended Next Action
**Ready for Phase 2D.6** (Phase 2D closure / Git preparation) upon explicit user approval.
