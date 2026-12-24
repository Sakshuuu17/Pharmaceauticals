# Phase 2D.4 — Independent Security & Functional Audit Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Audited Scope:** Phase 2D.3 — Secure Document Upload & Verification (local uncommitted implementation on `127.0.0.1:55321`)  
**Date:** December 24, 2026  
**Overall Verdict:** **`CONDITIONAL PASS`**

> **Verdict Basis:** **0 Critical, 0 High, and 0 Medium** security defects were found in Phase 2D.3. Limited non-blocking **Low** observations (`DOC-AUD-01`, `DOC-AUD-02`, and carry-forward `PROF-AUD-01`, `PROF-AUD-02`) and external production dependencies (antivirus scanner integration and distributed rate limiting) are documented below.

---

## 1. Audit Baseline & Scope

- **Git Baseline:** Branch `main`, `HEAD` at `f836a8d` (`feat(auth): complete authentication and authorization foundation`). All Phase 2D.1–2D.3 files remain local and uncommitted.
- **Local Isolation:** `supabase status` confirmed `linked_project: null`, API on `http://127.0.0.1:55321`, DB on `127.0.0.1:55322` (`supabase_db_pharmasite-local`). Production Supabase (`flqlisjpwtfgykqnffrf.supabase.co`) was not accessed.
- **Files & Objects Inspected:**
  - `supabase/migrations/20261224000004_documents_and_storage_links.sql` & `20261224000012_document_lifecycle_and_review.sql`
  - `src/lib/security/file-validation.ts`, `src/lib/security/malware-scanner.ts`, `src/lib/security/rate-limit.ts`
  - `src/lib/validation/documents.ts`, `src/services/pharmacy/document.service.ts`
  - `src/app/api/v1/pharmacy/documents/{route,upload/route,[id]/signed-url/route}.ts`
  - `src/app/api/v1/admin/documents/{route,[id]/signed-url/route,[id]/review/route,[id]/promote/route}.ts`
  - `src/components/pharmacy/document-manager.tsx`, `src/components/admin/document-review-table.tsx`
  - `src/app/(dashboard)/pharmacy/documents/page.tsx`, `src/app/(dashboard)/admin/documents/page.tsx`
  - `scripts/test-document-unit.mjs`, `scripts/test-document-integration.mjs`, `scripts/test-storage-http-api.mjs`

---

## 2. Findings Summary

| ID | Severity | Affected File / Object | Status | Summary |
| --- | --- | --- | --- | --- |
| `DOC-AUD-01` | **Low** | `src/services/pharmacy/document.service.ts:513-551` (`revokePromotedDocument`) | **OPEN** | Multi-step revocation (`pharmacies` update, `documents` update, Storage delete, `audit_logs` insert) is not wrapped in an atomic RPC. |
| `DOC-AUD-02` | **Low** | `scripts/test-document-integration.mjs:231-241` | **OPEN** | Verifies signed URL issuance (`200`, `token=`, `expiresIn: 300`) without fetching the URL itself (Storage signed URL fetch/expiry is covered separately in `test-storage-http-api.mjs` Check 6). |
| `PROF-AUD-01` | **Low** | `scripts/test-profile-and-concurrency.mjs` | **OPEN (Carry-Forward)** | Unverified-applicant HTTP assertion remains incomplete in `test-profile-and-concurrency.mjs`. |
| `PROF-AUD-02` | **Low** | `src/services/pharmacy/profile.service.ts` (`requestLegalIdentityReverification`) | **OPEN (Carry-Forward)** | Multi-step DB/audit writes are not wrapped in a single RPC. |

### Detailed Findings

#### `DOC-AUD-01` — Non-Atomic Multi-Step Revocation (**Low**)
- **Location:** `src/services/pharmacy/document.service.ts:513-551` (`revokePromotedDocument`)
- **Evidence:** Executes sequential `admin` updates on `pharmacies` (`storefront_image_doc_id = null`), `documents` (`review_status = 'revoked'`, `is_deleted = true`), `storage.from('public_media').remove(...)`, and `recordAuditEvent(...)`.
- **Security Impact:** If a transient error occurs mid-sequence, `pharmacies.storefront_image_doc_id` is cleared first (fail-closed for public display), but `documents.review_status` or the `public_media` blob could temporarily remain until retried. Access is strictly `super_admin`-only (`requireGlobalRole('super_admin')`).
- **Required Remediation:** Wrap the DB + audit updates in a `service_role`-only `revoke_promoted_document_atomic` RPC before removing the `public_media` object (Phase 2D.5 or Phase 2E).

#### `DOC-AUD-02` — Document Integration Test Does Not Fetch Signed URL (**Low**)
- **Location:** `scripts/test-document-integration.mjs:231-241`
- **Evidence:** Asserts `signedJson.signedUrl.includes('token=')` and `signedJson.expiresIn === 300` without issuing an HTTP `GET` to `signedJson.signedUrl` or testing a tampered token.
- **Security Impact:** Low; end-to-end Storage signed URL download before expiry and rejection after expiry are verified by `scripts/test-storage-http-api.mjs` Check 6 (`6/6` PASS).
- **Required Remediation:** Add an HTTP `GET` check on `signedJson.signedUrl` (expecting `200` + `%PDF-`) and a tampered-token check in `scripts/test-document-integration.mjs`.

---

## 3. Security & Architecture Assessments

### 3.1 Storage Security Assessment (**PASS**)
Verified directly against `supabase_db_pharmasite-local` (`storage.buckets` and `pg_policies`) and `scripts/test-storage-http-api.mjs`:
- `private_docs`: `public = f`, `file_size_limit = 5242880` (5 MiB), `allowed_mime_types = {application/pdf,image/jpeg,image/png}`.
- `public_media`: `public = t`, `file_size_limit = 2097152` (2 MiB), `allowed_mime_types = {image/jpeg,image/png,image/webp}`.
- `storage.objects` policies:
  - `storage_private_docs_insert` (`authenticated`): enforces `name !~~ '%..%'`, UUID first path segment, and `app_internal.is_pharmacy_member(folder_uuid, ARRAY['owner','admin'])`.
  - `storage_private_docs_select` (`authenticated`): enforces `is_reviewer_or_admin()` or `is_pharmacy_member(folder_uuid)`.
  - `storage_public_media_select` (`anon, authenticated`): `SELECT` only; no `INSERT`/`UPDATE`/`DELETE` policies exist for `anon` or `authenticated`.
- `test-storage-http-api.mjs` confirmed (`6/6` PASS) that anonymous users, cross-tenant users, disallowed MIME (`image/svg+xml`), and oversized (`>5 MB`) uploads are rejected, and direct `public_media` uploads by pharmacy users are rejected.

### 3.2 File-Validation Assessment (**PASS with Documented Parser Limitation**)
Inspected `src/lib/security/file-validation.ts` (`validateUploadedDocumentBytes`, `detectMagicByteMime`, `validateClientFilename`):
- Enforces magic-byte headers for PDF (`%PDF-1.x`/`%PDF-2.x`), JPEG (`FF D8 FF`), and PNG (`89 50 4E 47 0D 0A 1A 0A`), and rejects SVG/HTML/XML text headers early.
- Enforces MIME/extension consistency, empty-file rejection, size caps (`5 MiB` private / `2 MiB` storefront), path traversal (`..`, `/`, `\`, `\0`), and dangerous double extensions (`.php.pdf`, `.exe.png`, etc.).
- **Explicit Limitation:** Magic-byte validation inspects only the file header (first 8–64 bytes) and does not parse PDF/image structures or strip embedded scripts/polyglot payloads. Full content sanitization/AV scanning remains an external production dependency.

### 3.3 Malware Quarantine Assessment (**PASS — External AV Dependency Documented**)
Inspected `src/lib/security/malware-scanner.ts` and `src/services/pharmacy/document.service.ts`:
- `defaultMalwareScanner.scanBuffer()` returns `{ status: 'scan_unavailable', engine: 'none_configured' }`.
- `documents_insert_private_pending_only` RLS policy (`20261224000012_document_lifecycle_and_review.sql:34-52`) forces `review_status = 'pending_review'`, `scan_status = 'pending_scan'`, `reviewed_by IS NULL`, `reviewed_at IS NULL`, and `bucket = 'private_docs'`.
- Clients cannot submit `scan_status = 'clean'` via RLS (`authenticated` has no `UPDATE` grant on `public.documents` — verified via `information_schema.table_privileges`).
- Only `if (scanResult.status === 'clean')` in server-side `uploadPrivateDocument` updates `scan_status = 'clean'`; `infected` logs `document.upload.malware_detected` (`strict: true`) and aborts with `400 INFECTED_FILE`.
- If `scanner.scanBuffer` throws, `uploadPrivateDocument` fails closed before Storage upload.
- `promote_storefront_document_atomic` enforces `v_src.scan_status = 'clean'` (`SCAN_REQUIRED`). Approving a document does **not** bypass quarantine.

### 3.4 Signed URL Assessment (**PASS**)
- Pharmacy endpoint (`/api/v1/pharmacy/documents/[id]/signed-url`) enforces `requireVerifiedUser()` + `requirePharmacyMembership(['owner', 'admin'], doc.pharmacy_id)` + `expectedPharmacyId` check.
- Admin endpoint (`/api/v1/admin/documents/[id]/signed-url`) enforces `requireAnyGlobalRole(['super_admin', 'support_reviewer'])`.
- `SIGNED_URL_EXPIRY_SECONDS = 300` (5 minutes). `recordAuditEvent` logs `{ expiresInSeconds: 300 }` only—no signed URL or token is logged.
- `test-storage-http-api.mjs` Check 6 verified signed URL access succeeds before expiry and fails after expiry.

### 3.5 Document Lifecycle & RPC Ownership/Grants Assessment (**PASS**)
Verified in `supabase_db_pharmasite-local`:
- `review_document_atomic` and `promote_storefront_document_atomic` are owned by `postgres`, `SECURITY DEFINER` (`prosecdef = t`), with hardened `search_path=public, auth`.
- `EXECUTE` is revoked from `PUBLIC`, `anon`, and `authenticated`, and granted only to `service_role` (plus owner `postgres`).
- `review_document_atomic` locks the row `FOR UPDATE`, blocks self-approval (`SELF_APPROVAL_FORBIDDEN`), blocks terminal states (`revoked`, `expired`), and blocks duplicate `approved`/`rejected` reviews (`ALREADY_REVIEWED`), verified by concurrent `[200, 409]` test in `test-document-integration.mjs`.

### 3.6 Public-Media Promotion Assessment (**PASS**)
- `POST` and `DELETE` on `/api/v1/admin/documents/[id]/promote` enforce `requireGlobalRole('super_admin')` (`support_reviewer` and pharmacy members receive `403`).
- `promoteStorefrontDocument` and `promote_storefront_document_atomic` enforce `bucket = 'private_docs'`, `doc_category = 'storefront_image_pending'`, `review_status = 'approved'`, and `scan_status = 'clean'`.
- Destination paths are server-generated (`${src.pharmacy_id}/${randomUUID()}.${ext}`) and orphaned `public_media` blobs are removed if the RPC fails.

### 3.7 Audit-Log Integrity & Tenant Isolation Assessment (**PASS**)
- `review_document_atomic` and `promote_storefront_document_atomic` write `audit_logs` inside the PostgreSQL transaction with server-derived `p_admin_user_id` and `actor_role = 'super_admin'`.
- Service-layer `recordAuditEvent` uses `strict: true` for upload completion, malware detection, replacement, signed URL issuance, and revocation.
- `public.documents` grants `SELECT, INSERT` only to `authenticated` (`UPDATE`/`DELETE` revoked), with `documents_select_member_or_admin` and `documents_insert_private_pending_only` enforcing strict pharmacy isolation.

---

## 4. Test Evidence & Exact Commands

All checks were executed during this audit against isolated local Supabase (`127.0.0.1:55321` / `55322`) and a local Next.js production server (`next start -p 3097`), with **0 skipped** and **0 failed** tests:

| Check | Command | Result |
| --- | --- | --- |
| Format Check | `npm run format:check` | **PASS** (exit `0`) |
| ESLint | `npm run lint` | **PASS** (exit `0`) |
| TypeScript | `npm run typecheck` | **PASS** (exit `0`) |
| Migration Validator | `node scripts/validate-migrations.mjs` | **PASS** (`12 migrations, 20/20 RLS-enabled tables`) |
| Unit & Guard Suites | `node --import ./scripts/register-test-hooks.mjs --test scripts/test-document-unit.mjs scripts/test-auth-unit.mjs scripts/test-guards.mjs scripts/test-onboarding-unit.mjs` | **PASS** (`16/16` — `3` doc, `6` auth, `4` guards, `3` onboarding) |
| Production Build | `npx next build --webpack` | **PASS** (exit `0`) |
| Secret Scan | `grep -rnE "SERVICE_ROLE_KEY=eyJ\|sb_secret_\|SUPABASE_SERVICE_ROLE_KEY=.*[^_A-Z]" src/ scripts/ supabase/` | **PASS** (`0` secrets in tracked files; only gitignored `supabase/.temp/` local runtime) |
| pgTAP Suite | `supabase test db` | **PASS** (`Files=1, Tests=33, Result: PASS`) |
| Storage HTTP API | `node scripts/test-storage-http-api.mjs` | **PASS** (`6/6` checks) |
| Document Integration | `node --test scripts/test-document-integration.mjs` | **PASS** (`1/1`) |
| Auth & Onboarding Integration | `node --test scripts/test-auth-integration.mjs scripts/test-onboarding-integration.mjs` | **PASS** (`7/7`) |
| Profile & Concurrency | `node --test scripts/test-profile-and-concurrency.mjs` | **PASS** (`1/1`) |

---

## 5. Carry-Forward Finding Status

- **`ONB-AUD-01` – `ONB-AUD-04`:** **RESOLVED** (verified in Phase 2D.2.1 and re-verified passing in `test-profile-and-concurrency.mjs`).
- **`AUTH-AUD-09`, `AUTH-AUD-10`:** **RESOLVED** (verified in Phase 2C.3.1 and re-verified passing in `test-auth-integration.mjs`).
- **`PROF-AUD-01` (Low):** **OPEN** (unverified-applicant HTTP test in `test-profile-and-concurrency.mjs`).
- **`PROF-AUD-02` (Low):** **OPEN** (multi-step writes in `requestLegalIdentityReverification`).

---

## 6. External Production Dependencies & Remediation List

1. **External Production Dependency — Antivirus / Malware Scanner:** Integrate a production `MalwareScanner` implementation (e.g., ClamAV or cloud scanning service) before enabling `public_media` promotion in production; `defaultMalwareScanner` intentionally keeps uploads quarantined in `pending_scan`.
2. **External Production Dependency — Distributed Rate Limiter:** Replace `createLocalDevRateLimiter()` with Upstash Redis + Vercel WAF before production deployment.
3. **Low Remediation (`DOC-AUD-01`):** Wrap `revokePromotedDocument` DB/audit updates in an atomic `service_role`-only RPC.
4. **Low Remediation (`DOC-AUD-02`, `PROF-AUD-01`, `PROF-AUD-02`):** Add live signed-URL `GET` & tampered-token assertions in `test-document-integration.mjs`, add unverified-applicant HTTP assertion in `test-profile-and-concurrency.mjs`, and wrap `requestLegalIdentityReverification` in an atomic RPC.

---

## 7. Phase 2D.5 Readiness

**Ready for Phase 2D.5** (or Phase 2D closure/remediation pass) upon explicit user approval. No Critical, High, or Medium security defects block progression.
