# Phase 2B Final Closure Report — Database Schema, RLS & Storage

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main`)  
**Local Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Target Supabase Project (Untouched):** `https://flqlisjpwtfgykqnffrf.supabase.co`  
**Phase Status:** **PASS (Local Database Closure)** — Ready for Git commit/push upon explicit approval; **NOT** authorized for production push or launch.

---

## 1. Executive Summary

Phase 2B — Database Schema, RLS & Storage — has completed local implementation, security hardening, independent static audits, and isolated local runtime verification (`pharmasite-local` on `5532x` ports, `"linked_project": null`).

- **Runtime Verification (Phase 2B.3):** `PASS` (10/10 migrations applied cleanly, 20/20 application tables with Row Level Security enabled, 33/33 pgTAP assertions passing, 2/2 multi-session stock publication concurrency runs passing, 6/6 Storage HTTP API security checks passing).
- **Independent Runtime Audit (Phase 2B.3.1):** `PASS`, with two low-priority deferred test-enhancement items (`AUD-2B3-01`, `AUD-2B3-02`) explicitly retained for Phase 2D/2H.
- **Production & Legal Boundary:** Zero commands were executed against `flqlisjpwtfgykqnffrf.supabase.co`. Unresolved external legal/business decisions (`OQ-01`–`OQ-07`, `OQ-20`–`OQ-22`, signed UP FSDA circular copies, DPDP counsel review, and Supabase Pro/Vercel Pro budget approval) remain open and block production deployment.

---

## 2. Phase 2B Scope

### In Scope (Completed Locally)
1. Readiness review and decision-lock register (`Phase 2B.0` / `2B.0.1`).
2. Local PostgreSQL schema authoring across 10 ordered SQL migrations (`20261224000001`–`20261224000010`) covering 20 application tables, 13 enums, composite tenant-aware foreign keys, partial unique indexes, column-level `UPDATE` privileges, `app_internal` helper schema, 5 curated `public_*` views, and 2 Storage buckets (`private_docs`, `public_media`).
3. Deterministic fictional seed dataset (`supabase/seed.sql`).
4. Automated verification suites: static migration validator (`scripts/validate-migrations.mjs`), 33-assertion pgTAP suite (`supabase/tests/01_rls_and_integrity_tests.sql`), multi-session stock concurrency harness (`scripts/test-stock-concurrency.mjs`), and local Storage HTTP API test suite (`scripts/test-storage-http-api.mjs`).
5. Independent audits across readiness (`2B.0.1`), SQL security (`2B.1.1`), security corrections (`2B.2.1`), test quality (`2B.2.3`, `2B.2.5`), and local runtime verification (`2B.3.1`).

### Out of Scope / Prohibited
- Pushing migrations or executing SQL against production Supabase (`flqlisjpwtfgykqnffrf`).
- Modifying `.env*` secrets, installing production dependencies, deploying to Vercel, or starting Phase 2C application features.
- Claiming statutory compliance or closing unresolved client/legal decisions.

---

## 3. Complete Deliverable Inventory

### Database Migrations (`supabase/migrations/`)
1. [`20261224000001_extensions_and_enums.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/migrations/20261224000001_extensions_and_enums.sql) — `pgcrypto`, `pg_trgm`, and 13 domain enums.
2. [`20261224000002_identity_and_roles.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/migrations/20261224000002_identity_and_roles.sql) — `app_internal` schema, `user_profiles`, `user_roles`, `platform_settings`, `set_updated_at()`, `app_internal.handle_new_user()`, role helpers, RLS, and column-level grants.
3. [`20261224000003_pharmacies_and_memberships.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/migrations/20261224000003_pharmacies_and_memberships.sql) — `pharmacies`, `pharmacy_slug_history`, `pharmacy_memberships`, `app_internal.is_pharmacy_member`, column-level `UPDATE` restrictions on `pharmacies`.
4. [`20261224000004_documents_and_storage_links.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/migrations/20261224000004_documents_and_storage_links.sql) — `documents`, `fk_pharmacies_storefront_doc` (`ON DELETE RESTRICT`), `private_docs`-only client insert policy.
5. [`20261224000005_applications_and_licences.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/migrations/20261224000005_applications_and_licences.sql) — `pharmacy_applications`, `pharmacy_licences`, composite `fk_licences_document_same_pharmacy`.
6. [`20261224000006_pharmacists_and_assignments.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/migrations/20261224000006_pharmacists_and_assignments.sql) — `pharmacist_registry` (`super_admin`-only), `get_assignment_conflict_summary(uuid)`, `pharmacy_pharmacist_assignments`, composite photo FKs, `uq_assignments_same_pharmacy_active_uppc`.
7. [`20261224000007_medicine_catalogue.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/migrations/20261224000007_medicine_catalogue.sql) — `medicine_categories`, `medicines`, `pharmacy_medicines`.
8. [`20261224000008_stock_and_snapshots.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/migrations/20261224000008_stock_and_snapshots.sql) — `stock_records`, `stock_publication_snapshots`, `stock_snapshot_items`, `uq_stock_snapshot_current_per_pharmacy`, atomic `publish_stock_snapshot(uuid)` with `FOR UPDATE` row lock and `stock.published` audit log insertion.
9. [`20261224000009_complaints_privacy_and_audit.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/migrations/20261224000009_complaints_privacy_and_audit.sql) — `complaints`, `privacy_requests`, immutable `audit_logs` (zero `anon` inserts).
10. [`20261224000010_public_views_and_storage_buckets.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/migrations/20261224000010_public_views_and_storage_buckets.sql) — 5 curated `public_*` views, `private_docs` (private, 5 MiB) & `public_media` (public, 2 MiB) buckets, strict canonical UUID Storage RLS.

### Local Config, Seed & Test/Validation Tooling
- [`supabase/config.toml`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/config.toml) — Isolated local stack (`project_id = "pharmasite-local"`, ports `55321`–`55324`, analytics disabled, 5 MiB storage limit).
- [`supabase/seed.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/seed.sql) — Deterministic fictional seed data (2 fictional Uttar Pradesh pharmacies, fictional demo users, licences, pharmacist assignments, medicines, stock snapshots).
- [`supabase/tests/01_rls_and_integrity_tests.sql`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/supabase/tests/01_rls_and_integrity_tests.sql) — 33-assertion pgTAP suite (`SELECT plan(33);`).
- [`scripts/validate-migrations.mjs`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/scripts/validate-migrations.mjs) — Static migration, RLS, and pgTAP plan-count validator.
- [`scripts/test-stock-concurrency.mjs`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/scripts/test-stock-concurrency.mjs) — Multi-session stock publication concurrency test harness.
- [`scripts/test-storage-http-api.mjs`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/scripts/test-storage-http-api.mjs) — 6-check local Supabase Storage HTTP API test suite.

### Database Documentation (`docs/database/` — 19 files including this report)
- `phase-2b-readiness-report.md`, `database-decision-register.md`, `database-implementation-plan.md`, `rls-test-matrix.md`, `storage-security-test-plan.md`, `local-database-setup.md`, `architecture-sync-proposal.md`
- `phase-2b.0.1-independent-audit-report.md`
- `phase-2b.1-implementation-report.md`, `phase-2b.1.1-independent-sql-audit-report.md`
- `phase-2b.2-security-corrections-report.md`, `phase-2b.2.1-independent-verification-report.md`
- `phase-2b.2.2-test-coverage-completion-report.md`, `phase-2b.2.3-independent-test-quality-audit.md`, `phase-2b.2.4-test-defect-corrections-report.md`, `phase-2b.2.5-independent-re-audit-report.md`
- `phase-2b.3-local-runtime-verification-report.md`, `phase-2b.3.1-independent-runtime-audit-report.md`
- `phase-2b-final-closure-report.md` (this document)

---

## 4. Migration and Schema Summary

- **20 Application Tables (all in `public`, all with RLS enabled):**
  1. `user_profiles`
  2. `user_roles`
  3. `platform_settings`
  4. `pharmacies`
  5. `pharmacy_slug_history`
  6. `pharmacy_memberships`
  7. `documents`
  8. `pharmacy_applications`
  9. `pharmacy_licences`
  10. `pharmacist_registry`
  11. `pharmacy_pharmacist_assignments`
  12. `medicine_categories`
  13. `medicines`
  14. `pharmacy_medicines`
  15. `stock_records`
  16. `stock_publication_snapshots`
  17. `stock_snapshot_items`
  18. `complaints`
  19. `privacy_requests`
  20. `audit_logs`
- **5 Curated Public Views (`public_*`):** `public_pharmacies`, `public_pharmacy_licences`, `public_pharmacy_pharmacists`, `public_stock_snapshots`, `public_stock_snapshot_items`.
- **Key Integrity Invariants:**
  - Composite `(id, pharmacy_id)` foreign keys prevent cross-tenant linking across `pharmacies` storefront images (`ON DELETE RESTRICT`), `pharmacy_licences` documents, `pharmacy_pharmacist_assignments` photos, `stock_records`, `stock_publication_snapshots`, and `stock_snapshot_items`.
  - Partial unique index `uq_stock_snapshot_current_per_pharmacy` guarantees at most one `is_current = true` snapshot per pharmacy, enforced atomically inside `publish_stock_snapshot(uuid)` with `SELECT ... FOR UPDATE` on `pharmacies`.
  - Partial unique index `uq_assignments_same_pharmacy_active_uppc` prevents duplicate active UPPC assignments within the same pharmacy.

---

## 5. RLS and Storage Security Summary

- **Default-Deny & Tenant Isolation:** Every application table enables RLS (`relrowsecurity = true`) with `is_pharmacy_member` tenant checks and role-scoped policies.
- **Column-Level Workflow Protection:** Direct `UPDATE` privileges on `pharmacies` and `platform_settings` are restricted to approved non-privileged columns; `platform_settings` updates additionally require `updated_by = auth.uid()`.
- **Pharmacist Registry Isolation:** `pharmacist_registry` is restricted exclusively to `super_admin` (`is_super_admin()`). `support_reviewer` and `super_admin` access non-identifying conflict counts only via `get_assignment_conflict_summary(uuid)`.
- **Internal Schema & Function Hardening:** Helper functions (`is_pharmacy_member`, `handle_new_user`) reside in `app_internal` (not exposed via PostgREST); `PUBLIC` and `anon` `EXECUTE` privileges are revoked from security-sensitive functions.
- **Audit Immutability:** `audit_logs` permits no `UPDATE` or `DELETE` by any application role; `stock.published` audit insertion executes inside the same transaction as `publish_stock_snapshot(uuid)` so audit failure rolls back the publication.
- **Public Boundary:** `anon` has zero direct `SELECT` on base `stock_publication_snapshots` / `stock_snapshot_items` and zero direct `INSERT` on `complaints` / `privacy_requests`. Public views exclude `temporarily_unpublished` pharmacies and restricted licence fields (`legal_name`, `issued_on`, `retention_due_on`).
- **Storage Isolation:** `private_docs` enforces strict canonical UUID path validation (`NOT LIKE '%..%'` and regex check before UUID cast) and tenant membership checks. `public_media` has no client write path (`INSERT`/`UPDATE`/`DELETE` denied to `anon` and `authenticated`; reserved for server-side promotion).

---

## 6. Runtime Test Results (Observed in Phase 2B.3 & Audited in Phase 2B.3.1)

| Verification Suite | Outcome | Observed Result |
| --- | --- | --- |
| Migrations (`supabase db reset --local`) | **PASS** | `10/10` migrations applied cleanly + `supabase/seed.sql` loaded |
| RLS Table Coverage (`pg_class`) | **PASS** | `20/20` public tables with `relrowsecurity = true` |
| pgTAP Suite (`supabase test db`) | **PASS** | `33/33` assertions (`Files=1, Tests=33 ... Result: PASS`) |
| Concurrency Harness (`scripts/test-stock-concurrency.mjs`) | **PASS** | `2/2` runs passed (`2/2 succeeded`, `1` current snapshot invariant, `audit count = 2`) |
| Storage HTTP API (`scripts/test-storage-http-api.mjs`) | **PASS** | `6/6` checks passed (upload, download, cross-tenant denial, MIME rejection, size rejection, signed URL & `public_media` write denial) |

---

## 7. Independent Audit History

| Phase | Audit Report | Verdict | Outcome |
| --- | --- | --- | --- |
| Phase 2B.0.1 | `phase-2b.0.1-independent-audit-report.md` | `CONDITIONAL PASS` | 7 findings (`AUD-2B-01`..`07`) identified and resolved/tracked |
| Phase 2B.1.1 | `phase-2b.1.1-independent-sql-audit-report.md` | `CONDITIONAL PASS` | 9 SQL findings (`SQL-AUD-01`..`08`, `04b`) identified |
| Phase 2B.2.1 | `phase-2b.2.1-independent-verification-report.md` | `CONDITIONAL PASS` | All Phase 2B.2 SQL fixes verified; 5 test-coverage gaps flagged |
| Phase 2B.2.3 | `phase-2b.2.3-independent-test-quality-audit.md` | `CONDITIONAL PASS` | 4 test-quality defects (`TQA-01`..`04`) identified |
| Phase 2B.2.5 | `phase-2b.2.5-independent-re-audit-report.md` | `PASS` | All 4 `TQA` defects verified resolved by inspection |
| Phase 2B.3.1 | `phase-2b.3.1-independent-runtime-audit-report.md` | `PASS` | All Phase 2B.3 runtime results verified; 2 low-priority test improvements deferred (`AUD-2B3-01`, `AUD-2B3-02`) |

---

## 8. Finding Closure Matrix

| Finding ID | Source Phase | Original Severity | Original Issue | Correction Made | Evidence | Final Status | Follow-Up Phase |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `AUD-2B-01` | 2B.0.1 | High | Unrestricted table `UPDATE` could allow pharmacy users to mutate protected workflow fields | Column-level `UPDATE` grants on `pharmacies` and `platform_settings` | `20261224000002`, `20261224000003`, pgTAP assertions | **RESOLVED** | — |
| `AUD-2B-02` | 2B.0.1 | High | `anon` direct `SELECT` on stock snapshot base tables | Revoked base `SELECT`; curated `public_*` views only | `20261224000010`, pgTAP assertions | **RESOLVED** | — |
| `AUD-2B-03` | 2B.0.1 | Medium | Undefined `ON DELETE` behavior on composite storefront image FK | Explicit `ON DELETE RESTRICT` on `fk_pharmacies_storefront_doc` | `20261224000004` | **RESOLVED** | — |
| `AUD-2B-04` | 2B.0.1 | Low | Outdated `pharmacists` table reference in `docs/architecture/storage-and-data-lifecycle.md:36` | Documented correction proposal without silently editing approved Phase 1 docs | `docs/database/architecture-sync-proposal.md` | **DEFERRED** | Architecture doc sync / Phase 2D |
| `AUD-2B-05` | 2B.0.1 | High | Direct `anon` `INSERT` risk on `complaints` and `privacy_requests` | Zero `anon` `INSERT` grants/policies; routed via server API | `20261224000009`, pgTAP assertions | **RESOLVED** | — |
| `AUD-2B-06` | 2B.0.1 | Low | Missing deterministic fictional seed script | Added `supabase/seed.sql` with clearly fictional UP demo data | `supabase/seed.sql`, Phase 2B.3 `db reset` | **RESOLVED** | — |
| `AUD-2B-07` | 2B.0.1 | High | Client-side write risk to `public_media` | Denied `INSERT`/`UPDATE`/`DELETE` on `public_media` for `anon`/`authenticated` | `20261224000010`, `test-storage-http-api.mjs` Test 6 | **RESOLVED** | — |
| `SQL-AUD-01` | 2B.1.1 | Medium | `public_*` views exposed `temporarily_unpublished` or restricted licence fields | Filtered `public_pharmacies` and excluded `legal_name`, `issued_on`, `retention_due_on` | `20261224000010`, pgTAP assertions | **RESOLVED** | — |
| `SQL-AUD-02` | 2B.1.1 | High | Default `PUBLIC` `EXECUTE` on security-sensitive helpers | Moved internal helpers to `app_internal` and applied least-privilege `REVOKE`/`GRANT` | `20261224000002`, `20261224000003`, `20261224000006` | **RESOLVED** | — |
| `SQL-AUD-03` | 2B.1.1 | High | `support_reviewer` had bulk `SELECT` on `pharmacist_registry` | Restricted `pharmacist_registry` to `is_super_admin()`; added `get_assignment_conflict_summary(uuid)` | `20261224000006`, pgTAP assertions | **RESOLVED** | — |
| `SQL-AUD-04` | 2B.1.1 | High | Stock publication audit logging not atomic with snapshot swap | Moved `stock.published` audit insert inside `publish_stock_snapshot(uuid)` transaction | `20261224000008`, pgTAP rollback test, concurrency harness | **RESOLVED** | — |
| `SQL-AUD-04b` | 2B.1.1 | Medium | Storage RLS path parsing lacked strict canonical UUID validation | Added `NOT LIKE '%..%'` and canonical UUID regex guard before `::uuid` cast | `20261224000010`, `test-storage-http-api.mjs` | **RESOLVED** | — |
| `SQL-AUD-05` | 2B.1.1 | Medium | `platform_settings` `updated_by` could be spoofed | Enforced `updated_by = auth.uid()` in RLS `WITH CHECK` | `20261224000002`, pgTAP assertion | **RESOLVED** | — |
| `SQL-AUD-06` | 2B.1.1 | Medium | `handle_new_user()` exposure and search_path hardening | Moved to `app_internal.handle_new_user()` with explicit `search_path` | `20261224000002` | **RESOLVED** | — |
| `SQL-AUD-07` | 2B.1.1 | Medium | Insufficient negative security assertions in pgTAP | Expanded pgTAP suite to 33 assertions covering all critical boundaries | `supabase/tests/01_rls_and_integrity_tests.sql` | **RESOLVED** | — |
| `SQL-AUD-08` | 2B.1.1 | Low | Static validator could not replace runtime execution | Executed full runtime suite in Phase 2B.3 (`db reset`, `pgTAP`, concurrency, HTTP API) | `phase-2b.3-local-runtime-verification-report.md` | **RESOLVED** | — |
| `TQA-01` | 2B.2.3 | High | pgTAP `plan(...)` count mismatch | Corrected to `SELECT plan(33);` and added plan/count check in `validate-migrations.mjs` | `01_rls_and_integrity_tests.sql`, `validate-migrations.mjs`, `33/33` runtime pass | **RESOLVED** | — |
| `TQA-02` | 2B.2.3 | High | Invalid `pg_temp` trigger on permanent `audit_logs` table | Replaced with transaction-scoped `public._test_fail_stock_audit()` + `last_stock_published_at` assertion | `01_rls_and_integrity_tests.sql`, `33/33` runtime pass | **RESOLVED** | — |
| `TQA-03` | 2B.2.3 | Medium | Storage pgTAP tests only checked DB RLS, not Storage HTTP API | Separated DB RLS docs from HTTP API test plan and executed 6-check HTTP API suite | `storage-security-test-plan.md`, `test-storage-http-api.mjs` (`6/6` pass) | **RESOLVED** | — |
| `TQA-04` | 2B.2.3 | High | Concurrency script could mask login failures or mutate shared state | Enforced strict `signInWithPassword` abort, disposable pharmacy, and preserved `audit_logs`/FKs | `scripts/test-stock-concurrency.mjs` (`2/2` pass) | **RESOLVED** | — |
| `AUD-2B3-01` | 2B.3.1 | Low | `scripts/test-storage-http-api.mjs:184, 194` assert broad `notEqual(res.status, 200)` instead of exact expected HTTP error status | Retained as low-priority test hardening item | `phase-2b.3.1-independent-runtime-audit-report.md` | **DEFERRED** | Phase 2D / 2H |
| `AUD-2B3-02` | 2B.3.1 | Low | `scripts/test-storage-http-api.mjs:142-151` tests MIME header rejection at Supabase Storage layer, not spoofed-extension/magic-byte validation | Retained for Next.js server-side upload API implementation | `phase-2b.3.1-independent-runtime-audit-report.md` | **DEFERRED** | Phase 2D |

---

## 9. Deferred Technical Items

1. **`AUD-2B3-01` (Phase 2D / 2H):** Tighten `scripts/test-storage-http-api.mjs` lines 184 and 194 from `assert.notEqual(res.status, 200)` to explicit HTTP status expectations (`400`/`403`/`404`).
2. **`AUD-2B3-02` (Phase 2D):** Implement and test server-side magic-byte / spoofed-extension file validation in the Next.js document upload route before forwarding to `private_docs`.
3. **`AUD-2B-04` (Phase 2D / Architecture Sync):** Apply `docs/database/architecture-sync-proposal.md` to update the legacy `pharmacists` reference in `docs/architecture/storage-and-data-lifecycle.md:36` to `pharmacist_registry` and `pharmacy_pharmacist_assignments`.

---

## 10. Unresolved External Decisions & Blockers (Non-Blocking for Local Closure; Blocking for Production)

| Gate / Question | Description | Impact |
| --- | --- | --- |
| `OQ-01`–`OQ-04` & UP FSDA Circulars | Signed primary copies of reported 1 Oct 2026 directive and 6 Oct 2026 circular (`FSDA/OC/2026-27/3208`) not obtained; client identity and domain ownership pending | Blocks public launch claims and mandatory-field enforcement |
| `OQ-05` | Hospital pharmacy scope (brand/generic/PTR/PTC disclosures) unconfirmed | Provisional schema columns remain nullable/optional |
| `OQ-06` | Paid infrastructure budget (Supabase Pro & Vercel Pro) unapproved | Blocks production hosting, automated PITR backups, and Redis/WAF provisioning |
| `OQ-07` | Medicine stock granularity (availability bands vs exact counts) unconfirmed | Provisional schema supports snapshots with stale-data timestamps |
| `OQ-20`–`OQ-22` | Multi-pharmacist display rules, shared vs tenant-owned medicine catalogue rules, and formal retention schedules | Provisional defaults preserved in schema |
| DPDP Legal Review | Legal counsel sign-off on pharmacist photo lawful basis, notice, and retention ahead of `13 May 2027` commencement | Blocks production publication of pharmacist photos |

---

## 11. Security Acceptance Summary

### Runtime-Tested Controls (Verified in Phase 2B.3)
- 10/10 SQL migrations applied cleanly to isolated local PostgreSQL (`pharmasite-local`).
- RLS enabled on 20/20 application tables (`relrowsecurity = true`).
- 33/33 pgTAP assertions covering tenant isolation, column-level `UPDATE` restrictions, `super_admin`-only `pharmacist_registry`, `get_assignment_conflict_summary` authorization, `platform_settings` actor-spoofing rejection, atomic `publish_stock_snapshot` audit rollback, and DB-layer `storage.objects` RLS.
- 2/2 concurrent multi-session stock publication runs verifying single-current-snapshot invariant and `audit_logs` integrity.
- 6/6 Storage HTTP API tests covering `private_docs` upload/download, cross-tenant denial, MIME/size enforcement, signed URLs, and `public_media` write denial.

### Static / Code-Inspected Controls
- `app_internal` schema isolation and least-privilege `REVOKE`/`GRANT` matrix across all functions and views.
- Composite foreign-key definitions and `ON DELETE RESTRICT` behavior across tenant-owned tables.
- Static migration validator (`scripts/validate-migrations.mjs`) checks.

### Unresolved Legal & Business Decisions
- Legal basis for pharmacist photo publication under DPDP Act/Rules, unverified UP FSDA circular clauses, and formal retention schedules remain open external gates.

---

## 12. Production Restrictions

- **Do NOT** run `supabase db push` or apply these migrations to `https://flqlisjpwtfgykqnffrf.supabase.co` without explicit authorization and resolution of production environment gates.
- **Do NOT** deploy to Vercel or expose public endpoints until Phase 2C/2D/2E/2F/2G/2H implementation, security testing, and external legal/client gates are completed.
- **Do NOT** commit `supabase/.temp/` or any `.env` files containing credentials.

---

## 13. Next Phase Entry Criteria (Phase 2C — Authentication, Authorization & Core Server Services)

Phase 2B is formally ready for Git closure upon explicit user approval. Proceeding to **Phase 2C** requires:
1. User approval of this Phase 2B closure report and explicit authorization to commit and push Phase 2B deliverables to `origin/main`.
2. Explicit Phase 2C authorization to implement Supabase Auth session handling, RBAC middleware/server guards, and core server-side services against the Phase 2B schema.
