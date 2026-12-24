# Phase 2E.1 — Independent Database Security & Runtime Closure Audit

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main`)  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Audit Type:** Strictly Read-Only Independent Database Security & Runtime Closure Audit  
**Date:** December 24, 2026  

---

## Executive Verdict

- **Overall Audit Verdict:** **`CONDITIONAL PASS`**
- **1. LOCAL DATABASE FOUNDATION:** **YES — Ready to formally close the local database implementation and verification phase** (`0` Critical, `0` High, `0` Medium defects; `14/14` migrations, `20/20` RLS tables, `33/33` pgTAP, `6/6` tightened Storage HTTP API checks, `2/2` stock concurrency checks against the 14-migration stack).
- **2. PRODUCTION READINESS:** **NO — Not ready for production deployment** (external production infrastructure, antivirus integration, Edge CDN verification, and legal/budget gates remain open blockers).

---

## A. Git Baseline & Uncommitted Change Inventory
- **Branch:** `main`
- **Local `HEAD` & `origin/main`:** `b18477e937e118fc61cebe95c22e5ea855c8c816` (all 4 Phase 2D commits `cc71e05`, `fd0bb50`, `c844b45`, `b18477e` present remotely).
- **Expected Uncommitted Local Changes (Phase 2E.0.2):**
  - Modified: `scripts/test-storage-http-api.mjs`
  - Added: `docs/database/phase-2e.0.2-storage-test-precision-report.md`
- **Audit Scope Addition:** `docs/database/phase-2e.1-independent-database-closure-audit.md` *(this report)*. Zero unexpected modifications.

---

## B. Migration-by-Migration Review (`000001`–`000014`)
Verified directly against `supabase/migrations/` and `supabase_migrations.schema_migrations` (`14` rows applied in `supabase_db_pharmasite-local`):
- **`000001`–`000010` (Phase 2B Core):** Extensions (`pgcrypto`, `pg_trgm`), 13 enums, identity/roles (`app_internal`), pharmacies/memberships with column-level `UPDATE` restrictions, `documents` with composite FK `fk_pharmacies_storefront_doc` (`ON DELETE RESTRICT`), applications/licences, `pharmacist_registry` (`super_admin`-only) + `get_assignment_conflict_summary`, medicine catalogue, `stock_publication_snapshots` with `uq_stock_snapshot_current_per_pharmacy` + `publish_stock_snapshot`, complaints/privacy/immutable `audit_logs`, 5 `public_*` views, and Storage buckets/policies.
- **`000011` (`atomic_onboarding_and_profile_description`):** Adds `pharmacies.description`, updates `public_pharmacy_profiles`, adds `submit_pharmacy_application_atomic` & `decide_pharmacy_application_atomic` (`FOR UPDATE` + self-approval block).
- **`000012` (`document_lifecycle_and_review`):** Adds `document_review_status` & `malware_scan_status`, tightens `documents_insert_private_pending_only`, adds `review_document_atomic` & `promote_storefront_document_atomic` (requiring `approved` + `clean`).
- **`000013` (`atomic_revocation_and_reverification`):** Adds `documents.storage_deleted_at`, `begin_revoke_promoted_document_atomic`, `complete_revoke_promoted_document_atomic`, and `request_legal_reverification_atomic`.
- **`000014` (`private_revocable_public_media`):** Converts `public_media` to `public = false`, drops `storage_public_media_select`, omits `object_path` (`NULL::text AS storefront_image_path`), and exposes `storefront_image_doc_id` only for eligible active/approved/clean/unexpired documents.

---

## C. RLS & Tenant Isolation Matrix (Live Verified)
- `20/20` public tables have `rowsecurity = true` (`pg_tables`).
- Composite tenant FKs enforce same-pharmacy integrity across `documents`, `pharmacy_licences`, `pharmacy_pharmacist_assignments`, `stock_records`, and `stock_snapshot_items` with `ON DELETE RESTRICT`.
- `anon` is denied base `pharmacies`, `stock_publication_snapshots`, `audit_logs`, `pharmacist_registry`, and `private_docs`/`public_media` Storage objects.
- `audit_logs` revokes `UPDATE`/`DELETE` from `anon`/`authenticated`; `platform_settings` rejects `updated_by` spoofing.

---

## D. RPC Privilege & `SECURITY DEFINER` Matrix (Live Verified)
Inspected `pg_proc` and `information_schema.routine_privileges` in `supabase_db_pharmasite-local`:
- All `14` `SECURITY DEFINER` functions (`5` in `app_internal`, `9` in `public`) are owned by `postgres`, `prosecdef = t`, and have `search_path = public, auth`.
- **Restricted to `postgres` + `service_role` only (`0` `PUBLIC`/`anon`/`authenticated` execute):** `begin_revoke_promoted_document_atomic`, `complete_revoke_promoted_document_atomic`, `decide_pharmacy_application_atomic`, `promote_storefront_document_atomic`, `request_legal_reverification_atomic`, `review_document_atomic`, `submit_pharmacy_application_atomic`.
- **Restricted to `authenticated` + `postgres` + `service_role` (`0` `PUBLIC`/`anon` execute):** `publish_stock_snapshot`, `get_assignment_conflict_summary`, and `app_internal` RLS helpers (`has_global_role`, `is_pharmacy_member`, `is_reviewer_or_admin`, `is_super_admin`).

---

## E. Storage & Document Security Matrix
- `private_docs`: `public = f`, `file_size_limit = 5242880`; `storage_private_docs_insert` & `storage_private_docs_select` enforce UUID first folder segment, no `..`, and active pharmacy membership (or reviewer/admin for SELECT).
- `public_media`: `public = f`, `file_size_limit = 2097152`; **0** `anon`/`authenticated` Storage policies (`service_role` only).
- Controlled delivery (`GET`/`HEAD /api/v1/public/documents/[id]`): IP-scoped rate limit (`120/60s`, fail-closed `503` in prod without Upstash), UUID check (`404`), fresh DB/pharmacy eligibility checks on every request, `blob.stream()` delivery, and `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`.

---

## F. Runtime Test Evidence Matrix

| Suite | File | Result | Database Target | Execution Phase |
| --- | --- | --- | --- | --- |
| pgTAP | `supabase/tests/01_rls_and_integrity_tests.sql` | **33/33 PASS** | Local `127.0.0.1:55322` | Phase 2D.5.4 (post-000014) |
| Storage HTTP API | `scripts/test-storage-http-api.mjs` | **6/6 PASS** | Local `127.0.0.1:55321` | Phase 2E.0.2 (post-000014) |
| Stock Concurrency | `scripts/test-stock-concurrency.mjs` | **PASS (`2/2` concurrent, `1` snapshot, `2` audits)** | Local `127.0.0.1:55321` | Phase 2E.0.1 (post-000014) |
| Document & Negative-State Integration | `scripts/test-document-integration.mjs` | **1/1 PASS** | Local `127.0.0.1:55321` + `next start` | Phase 2D.5.6 (post-000014) |
| Profile & Concurrency Integration | `scripts/test-profile-and-concurrency.mjs` | **1/1 PASS** | Local `127.0.0.1:55321` + `next start` | Phase 2D.5.2 (post-000014) |
| Auth & Onboarding Integration | `scripts/test-{auth,onboarding}-integration.mjs` | **7/7 PASS** | Local `127.0.0.1:55321` + `next start` | Phase 2D.5.2 (post-000014) |
| Unit & Guard Suites | `scripts/test-{auth,document,onboarding}-unit.mjs`, `test-guards.mjs` | **18/18 PASS** | Local / Mocked Redis | Phase 2D.6 (post-000014) |

---

## G. Phase 2E.0.2 Assertion Correction Review (`AUD-2B3-01`)
Inspected `scripts/test-storage-http-api.mjs:213-224`:
- `expiredFetch.status` asserts `[400, 403].includes(expiredFetch.status)`.
- `anonFetch.status` asserts `[400, 403, 404].includes(anonFetch.status)`.
- Unexpected `5xx` (`500`/`502`/`503`), `3xx` redirects, and `200` responses all fail the assertions. No test coverage was removed.

---

## H. Remaining Security Risks & Limitations (Non-Blocking for Local Closure)
1. **`DB-CONC-01` (Informational):** `scripts/test-stock-concurrency.mjs` uses `Promise.all` across independent HTTP connections without a forced DB sleep/latch; `FOR UPDATE` + `uq_stock_snapshot_current_per_pharmacy` still enforce serialization at the SQL layer.
2. **`DB-PGTAP-01` (Low):** `supabase/tests/01_rls_and_integrity_tests.sql` covers Phase 2B controls; Phase 2D RPCs (`000011`–`000014`) are runtime-tested via Node integration suites rather than additional pgTAP assertions.
3. **In-Flight Stream Guarantee:** Revocation blocks all subsequent requests immediately (`404`), but cannot mid-abort an already-authorized in-flight stream (`<= 2 MiB`).

---

## I. Production-Only Blockers
1. **Live Distributed Upstash Redis:** `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` across Vercel serverless instances.
2. **Production `MalwareScanner` AV Integration:** Required before enabling `public_media` promotion in production.
3. **Vercel Edge/CDN `no-store` Verification** & **Production Storage/Env Configuration**.
4. **External Legal & Commercial Gates:** UP FSDA signed circular verification, DPDP legal review, `OQ-01`–`OQ-07`, `OQ-20`–`OQ-22`, and Pro tier budget approvals.

---

## J. Historical Phase 2B.3 Reconciliation
Phase 2B.3 originally closed with `10` migrations (`000001`–`000010`). Phase 2D extended the schema to `14` migrations (`000011`–`000014`) and converted `public_media` to private. `docs/database/phase-2b-post-closure-addendum.md` accurately reconciles this without rewriting Phase 2B history, and Phase 2E.0.1 + 2E.0.2 re-verified `test-stock-concurrency.mjs` and `test-storage-http-api.mjs` directly against the 14-migration local stack.

---

## K. Formal Closure Recommendation
**Approve local database phase closure** (including committing the two Phase 2E.0.2 files `scripts/test-storage-http-api.mjs` and `docs/database/phase-2e.0.2-storage-test-precision-report.md` + this report when ready) and proceed to **Phase 2E** planning/implementation upon explicit user approval. **Do not** deploy to production until all Section I blockers are resolved.
