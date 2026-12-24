# Phase 2B.1.1 — Independent SQL Security & Migration Audit Report

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 24, 2026  
**Audit Type:** Strictly Read-Only Independent SQL & Security Audit *(Zero existing files modified; zero SQL executed; zero fixes auto-applied)*  
**Overall Verdict:** **`CONDITIONAL PASS`** *(Core 20-table schema, composite FKs, column-level `UPDATE` guards, curated views, and `public_media` lockdown are fundamentally sound, **but 4 High-priority items (`SQL-AUD-01`–`04`) and 3 Medium-priority items (`SQL-AUD-05`–`07`) must be fixed in Phase 2B.2 before running live tests or pushing to any remote database.**)*

---

## 1. Executive Summary & Section Grades

| Audit Area | Grade | Summary |
| :--- | :---: | :--- |
| **Migration Correctness & Syntax** | **PASS** | Dependency order `001`→`010` is acyclic; enums, `pg_trgm`, composite FKs, partial unique indexes, and `ON DELETE RESTRICT` are valid PostgreSQL 15+ SQL. |
| **Public View Security** | **CONDITIONAL PASS** | Zero `anon` base-table `SELECT`; 5 curated `public_*` views omit internal `published_by`/`verified_by` UUIDs. Minor question on exposing `legal_name`/`district`/`city` when `status = 'temporarily_unpublished'` (`SQL-AUD-01`). |
| **`SECURITY DEFINER` Functions** | **CONDITIONAL PASS** | `SET search_path = public, auth` and schema-qualified refs are set, **but** `has_global_role`, `is_super_admin`, `is_reviewer_or_admin`, `is_pharmacy_member` lack `REVOKE ALL FROM PUBLIC` (`SQL-AUD-02`), and `publish_stock_snapshot` omits writing an `audit_logs` entry (`SQL-AUD-04`). |
| **Grants & Column Privileges** | **PASS** | `AUD-2B-01`, `AUD-2B-02`, `AUD-2B-05` are genuinely enforced via `REVOKE ALL` + column-level `GRANT UPDATE (...)`. |
| **`pharmacist_registry` Access** | **FAIL / NEEDS FIX** | `006:65` grants `support_reviewer` bulk `SELECT` over all UPPC numbers via `is_reviewer_or_admin()`, contradicting Phase 1.7 guidance restricting `pharmacist_registry` strictly to `super_admin`/server (`SQL-AUD-03`). |
| **Storage Security** | **CONDITIONAL PASS** | `private_docs` is private; `public_media` has 0 client write policies (`AUD-2B-07`). Regex `^[0-9a-f-]{36}$` in `010:157,168` can cause a `22P02` cast error on malformed 36-char strings (`SQL-AUD-04b`). |
| **Stock Publication Concurrency** | **PASS** *(w/ audit gap)* | `FOR UPDATE` row lock + `uq_stock_snapshot_current_per_pharmacy` + `UNIQUE (snapshot_id, pharmacy_medicine_id)` cleanly serialize concurrent publishes; add `stock.published` audit insert (`SQL-AUD-04`). |
| **pgTAP Coverage (`01_rls_and_integrity_tests.sql`)** | **CONDITIONAL PASS** | 12 structural/privilege assertions are valid, **but** zero runtime JWT-impersonated row-level, composite-FK failure, concurrency, or Storage RLS tests exist yet (`SQL-AUD-07`). |
| **Static Validator (`validate-migrations.mjs`)** | **PASS** *(w/ scope note)* | Useful CI sanity check for expected patterns, **not** a SQL parser or runtime RLS verifier (`SQL-AUD-08`). |

---

## 2. Detailed Findings Register

### Critical Issues
*(0 Critical issues permitting unauthenticated PII leaks, cross-tenant writes, or client-side role escalation found.)*

### High-Priority Findings *(Must Fix in Phase 2B.2 Before Live Push)*

| Finding ID | Severity | File & Line(s) | SQL Evidence & Explanation | Required Correction |
| :--- | :---: | :--- | :--- | :--- |
| **`SQL-AUD-03`** | **High** | `20261224000006_pharmacists_and_assignments.sql:65` | `CREATE POLICY pharmacist_registry_select_admin_only ... USING (public.is_reviewer_or_admin());` grants `support_reviewer` `SELECT` over **all** `normalized_uppc_no` values in `pharmacist_registry`, contradicting `phase-1.7-final-verification-report.md` (*Sec. 3.1*: lock strictly to `super_admin`/server). | Change policy `USING` to **`public.is_super_admin()`**; expose only a boolean/count conflict flag to `support_reviewer` inside the review view/RPC. |
| **`SQL-AUD-02`** | **High** | `20261224000002_identity_and_roles.sql:56-90`, `20261224000003_pharmacies_and_memberships.sql:65-85` | PostgreSQL grants `EXECUTE` on new functions to `PUBLIC` (incl. `anon`) by default. Unlike `publish_stock_snapshot` (`008:139`), `has_global_role`, `is_super_admin`, `is_reviewer_or_admin`, and `is_pharmacy_member` lack `REVOKE ALL ON FUNCTION ... FROM PUBLIC`. Any `authenticated` user can probe `is_pharmacy_member(other_uuid)` via PostgREST RPC. | Add `REVOKE ALL ON FUNCTION ... FROM PUBLIC; GRANT EXECUTE ON FUNCTION ... TO authenticated;` (and keep internal helpers non-callable by `anon`). |
| **`SQL-AUD-04`** | **High** | `20261224000008_stock_and_snapshots.sql:63-137`, `20261224000009_complaints_privacy_and_audit.sql:40-53` | `publish_stock_snapshot(uuid)` executes as `SECURITY DEFINER` and updates snapshots + `pharmacies.last_stock_published_at`, **but never inserts a `stock.published` row into `public.audit_logs`** (required by `workflow-architecture.md` WF-6). | Insert `stock.published` into `public.audit_logs` inside `publish_stock_snapshot(uuid)` in the same atomic transaction. |
| **`SQL-AUD-01`** | **High** | `20261224000010_public_views_and_storage_buckets.sql:4-31` | `public_pharmacy_profiles` exposes `legal_name`, `district`, and `city` for `temporarily_unpublished` pharmacies (whereas `address_line`, `pincode`, `public_phone`, `public_email` are masked to `NULL`). Also `public_pharmacy_licences` (`010:49-64`) exposes `issued_on` and `retention_due_on` — confirm with legal counsel. | Mask `legal_name` on `temporarily_unpublished` / `suspended` if only a neutral status notice is desired, and verify `issued_on`/`retention_due_on` public visibility. |

### Medium-Priority Findings

| Finding ID | Severity | File & Line(s) | Explanation | Recommended Correction |
| :--- | :---: | :--- | :--- | :--- |
| **`SQL-AUD-04b`** | **Medium** | `20261224000010_public_views_and_storage_buckets.sql:157, 168` | Storage RLS uses `~ '^[0-9a-f-]{36}$'` before casting `::uuid`, which matches invalid 36-char strings (e.g., 36 hyphens/hex chars) and would throw `22P02` at runtime instead of returning `false`. | Replace with strict UUID v4/hex regex `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`. |
| **`SQL-AUD-05`** | **Medium** | `20261224000002_identity_and_roles.sql:133-137` | `platform_settings_update_super_admin` `WITH CHECK (public.is_super_admin())` does not enforce `updated_by = auth.uid()`. | Add `AND (updated_by IS NULL OR updated_by = auth.uid())` in `WITH CHECK`. |
| **`SQL-AUD-06`** | **Medium** | `20261224000002_identity_and_roles.sql:3-10` | No `auth.users` signup trigger (`handle_new_user()`) or `authenticated` `INSERT` policy exists yet to populate `user_profiles` on registration. | Add `handle_new_user()` trigger or document server-side `service_role` profile creation in Phase 2C. |
| **`SQL-AUD-07`** | **Medium** | `supabase/tests/01_rls_and_integrity_tests.sql:1-109` | pgTAP tests only check `pg_class`, `has_table_privilege`, `has_column_privilege`, and `pg_policies` metadata — **zero** JWT-impersonated row-level cross-tenant queries, composite-FK failure tests, duplicate-UPPC tests, or concurrent `publish_stock_snapshot` tests exist yet. | Expand `supabase/tests/` in Phase 2B.2 with JWT-claim (`SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claims = ...`) behavioral tests. |

### Low-Priority Findings

| Finding ID | Severity | File & Line(s) | Explanation | Recommendation |
| :--- | :---: | :--- | :--- | :--- |
| **`SQL-AUD-08`** | **Low** | `scripts/validate-migrations.mjs:1-116` | Regex-based static check only; cannot detect PostgreSQL runtime errors, missing `REVOKE EXECUTE FROM PUBLIC`, or faulty RLS logic. | Keep as fast pre-commit check, never as a substitute for `supabase test db` under Docker. |

---

## 3. Local Execution Readiness Assessment
- **Are the migrations syntactically valid to run locally?** **Yes** (`001`–`010` are cleanly ordered and syntactically valid PostgreSQL 15+ SQL).
- **Are they ready for remote/staging push as-is?** **No** — resolve `SQL-AUD-03`, `SQL-AUD-02`, `SQL-AUD-04`, `SQL-AUD-04b`, `SQL-AUD-05`, and `SQL-AUD-07` in **Phase 2B.2** first, then execute `supabase db reset && supabase test db` in a Docker-enabled environment.

> **STOP:** Read-only audit complete. Zero existing files were modified, zero SQL executed, zero dependencies installed, and zero commits/pushes made. Awaiting explicit approval from **VinayakAI**.
