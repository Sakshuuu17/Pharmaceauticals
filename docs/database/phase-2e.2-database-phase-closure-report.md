# Phase 2E.2 — Database Phase Closure Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `b18477e`)  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Target Production Supabase (Untouched):** `https://flqlisjpwtfgykqnffrf.supabase.co`  
**Date:** December 24, 2026  
**Overall Verdict:** **`CONDITIONAL PASS`** *(Local database foundation closed and verified; production deployment remains blocked on external infrastructure, antivirus, CDN, and legal/business approvals.)*

---

## 1. Executive Summary
The PharmaSite database foundation (`000001`–`000014`) is **implemented, tested locally, and independently audited** (`Phase 2E.1` verdict: `CONDITIONAL PASS`). All 20 application tables enforce Row Level Security, all 14 `SECURITY DEFINER` functions enforce `search_path = public, auth`, both Storage buckets (`private_docs` and `public_media`) are private, and all local test suites pass against the 14-migration stack. **PharmaSite is NOT production-ready** until all external blockers in `docs/database/phase-2e.2-production-readiness-blockers.md` are resolved.

---

## 2. Database Architecture & All 14 Migrations (`000001`–`000014`)

| Migration | Phase | Purpose | Status |
| --- | :---: | --- | --- |
| `20261224000001_extensions_and_enums.sql` | 2B | `pgcrypto`, `pg_trgm`, 13 domain enums | Implemented, tested locally, audited |
| `20261224000002_identity_and_roles.sql` | 2B | `app_internal` schema, `user_profiles`, `user_roles`, `platform_settings`, `handle_new_user()`, role helpers | Implemented, tested locally, audited |
| `20261224000003_pharmacies_and_memberships.sql` | 2B | `pharmacies`, `pharmacy_slug_history`, `pharmacy_memberships`, `is_pharmacy_member`, column-level `UPDATE` grants | Implemented, tested locally, audited |
| `20261224000004_documents_and_storage_links.sql` | 2B | `documents`, composite `fk_pharmacies_storefront_doc` (`ON DELETE RESTRICT`), pending-only insert RLS | Implemented, tested locally, audited |
| `20261224000005_applications_and_licences.sql` | 2B | `pharmacy_applications`, `pharmacy_licences`, composite `fk_licences_document_same_pharmacy` | Implemented, tested locally, audited |
| `20261224000006_pharmacists_and_assignments.sql` | 2B | `pharmacist_registry` (`super_admin`-only), `get_assignment_conflict_summary`, `pharmacy_pharmacist_assignments` | Implemented, tested locally, audited |
| `20261224000007_medicine_catalogue.sql` | 2B | `medicine_categories`, `medicines`, `pharmacy_medicines` | Implemented, tested locally, audited |
| `20261224000008_stock_and_snapshots.sql` | 2B | `stock_records`, `stock_publication_snapshots`, `stock_snapshot_items`, `uq_stock_snapshot_current_per_pharmacy`, `publish_stock_snapshot` | Implemented, tested locally, audited |
| `20261224000009_complaints_privacy_and_audit.sql` | 2B | `complaints`, `privacy_requests`, immutable `audit_logs` | Implemented, tested locally, audited |
| `20261224000010_public_views_and_storage_buckets.sql` | 2B | 5 curated `public_*` views, `private_docs` & `public_media` buckets & Storage RLS | Implemented, tested locally, audited |
| `20261224000011_atomic_onboarding_and_profile_description.sql` | 2D | `pharmacies.description`, updated `public_pharmacy_profiles`, `submit_pharmacy_application_atomic`, `decide_pharmacy_application_atomic` | Implemented, tested locally, audited |
| `20261224000012_document_lifecycle_and_review.sql` | 2D | `document_review_status` & `malware_scan_status` enums, lifecycle columns, `review_document_atomic`, `promote_storefront_document_atomic` | Implemented, tested locally, audited |
| `20261224000013_atomic_revocation_and_reverification.sql` | 2D | `documents.storage_deleted_at`, `begin_revoke_promoted_document_atomic`, `complete_revoke_promoted_document_atomic`, `request_legal_reverification_atomic` | Implemented, tested locally, audited |
| `20261224000014_private_revocable_public_media.sql` | 2D | Converts `public_media` to `public = false`, drops `storage_public_media_select`, omits `object_path`, exposes `storefront_image_doc_id` | Implemented, tested locally, audited |

---

## 3. All 20 Tables & RLS Status (Live Verified)
All 20 tables in `public` have `rowsecurity = true`:
`audit_logs`, `complaints`, `documents`, `medicine_categories`, `medicines`, `pharmacies`, `pharmacist_registry`, `pharmacy_applications`, `pharmacy_licences`, `pharmacy_medicines`, `pharmacy_memberships`, `pharmacy_pharmacist_assignments`, `pharmacy_slug_history`, `platform_settings`, `privacy_requests`, `stock_publication_snapshots`, `stock_records`, `stock_snapshot_items`, `user_profiles`, `user_roles`.

---

## 4. Privileged Functions, Tenant Isolation, Storage & Controlled Delivery
- **Privileged RPCs (`14` `SECURITY DEFINER` functions):** All owned by `postgres` with `search_path = public, auth`. Seven Phase 2D workflow RPCs (`submit_pharmacy_application_atomic`, `decide_pharmacy_application_atomic`, `review_document_atomic`, `promote_storefront_document_atomic`, `begin_revoke_promoted_document_atomic`, `complete_revoke_promoted_document_atomic`, `request_legal_reverification_atomic`) are `service_role` + `postgres` only. `publish_stock_snapshot`, `get_assignment_conflict_summary`, and `app_internal` helpers exclude `PUBLIC` and `anon`.
- **Tenant Isolation & Composite FKs:** Same-pharmacy composite FKs (`ON DELETE RESTRICT`) protect `documents`, `pharmacy_licences`, `pharmacy_pharmacist_assignments`, `stock_records`, and `stock_snapshot_items`.
- **Storage & Controlled Public Delivery:** Both `private_docs` (`5 MiB`) and `public_media` (`2 MiB`) are private (`public = false`) with zero `anon`/`authenticated` policies on `public_media`. `GET`/`HEAD /api/v1/public/documents/[id]` enforces IP-only rate limiting (`120/60s`, fail-closed `503` in prod without Upstash), UUID validation (`404`), fresh DB/pharmacy eligibility checks, `blob.stream()` delivery, and `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`.
- **Stock Snapshots, Onboarding & Public Views:** `publish_stock_snapshot` locks the pharmacy row `FOR UPDATE`, enforces `uq_stock_snapshot_current_per_pharmacy`, and writes `stock.published` atomically. `public_*` views minimize public data (`legal_name`, `issued_on`, `retention_due_on`, internal `object_path` omitted).

---

## 5. Test Suites & Exact Verified Results (With Phase Attribution)

| Suite | Result | Phase Executed | Scope |
| --- | --- | :---: | --- |
| `node scripts/validate-migrations.mjs` | **PASS** (`14` migrations, `20/20` RLS) | 2E.2 | Static SQL/audit controls |
| `npm run format:check`, `lint`, `typecheck` | **PASS** (`0`) | 2E.2 | Formatting, ESLint, TypeScript |
| Secret scan (`grep -rnE`) | **PASS** (`NO_SECRETS_FOUND`) | 2E.2 | Tracked source, scripts, SQL |
| `node scripts/test-storage-http-api.mjs` | **PASS** (`6/6`, tightened `[400,403]` / `[400,403,404]`) | 2E.0.2 | Local Storage HTTP API |
| `node scripts/test-stock-concurrency.mjs` | **PASS** (`2/2` concurrent, `1` snapshot, `2` audits) | 2E.0.1 | Local 14-migration stock concurrency |
| `supabase test db` | **PASS** (`33/33`) | 2D.5.4 | pgTAP RLS & integrity |
| `node --test scripts/test-document-integration.mjs` | **PASS** (`1/1`) | 2D.5.6 | Upload, signed URL, delivery, negative states, revocation |
| `node --test scripts/test-profile-and-concurrency.mjs` | **PASS** (`1/1`) | 2D.5.2 | Unverified `403`, profile, concurrent reverification |
| `node --test scripts/test-{auth,onboarding}-integration.mjs` | **PASS** (`7/7`) | 2D.5.2 | Auth lifecycle, onboarding, RBAC |
| Unit & guard suites (`test-{auth,document,onboarding}-unit.mjs`, `test-guards.mjs`) | **PASS** (`18/18`) | 2D.6 | Guards, file validation, Upstash fail-closed mocks |
| Live Upstash Redis / Prod AV / Vercel CDN | **NOT RUN** | — | Production blocked / external approval |

---

## 6. Known Limitations, Production Blockers & Unresolved Decisions
- **Known Limitations:** `test-stock-concurrency.mjs` lacks a forced DB scheduling latch (`DB-CONC-01`); Phase 2D RPCs are tested via Node integration rather than pgTAP (`DB-PGTAP-01`); already-authorized in-flight streams (`<= 2 MiB`) are not mid-aborted on revocation.
- **Production Blockers & Unresolved Decisions:** See `docs/database/phase-2e.2-production-readiness-blockers.md` (`UPSTASH_REDIS_REST_URL`/`TOKEN`, `MalwareScanner` AV, Vercel Edge CDN `no-store`, monitoring/alerting, signed UP FSDA circular, DPDP legal review, `OQ-01`–`OQ-07`, `OQ-20`–`OQ-22`, Pro tier budget approvals).

---

## 7. Local-vs-Production Readiness & Next Steps
- **Local Database Foundation:** **CLOSED / READY** for subsequent local application feature phases (Phase 2E/2F).
- **Production Deployment:** **BLOCKED** — Do not link or push to production Supabase (`flqlisjpwtfgykqnffrf`) until all production blockers are resolved.
- **Next Step:** Commit Phase 2E.0.2–2E.2 files upon explicit user approval, then proceed to Phase 2E planning.
