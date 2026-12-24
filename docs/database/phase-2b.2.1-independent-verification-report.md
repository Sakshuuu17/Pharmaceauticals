# Phase 2B.2.1 — Independent Verification Report (Phase 2B.2 Corrections)

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 24, 2026  
**Audit Type:** Strictly Read-Only Independent Verification *(Zero existing files modified; zero SQL executed; zero fixes auto-applied)*  
**Executive Verdict:** **`CONDITIONAL PASS`** *(Every Phase 2B.2 SQL security correction `SQL-AUD-01` through `SQL-AUD-06` is **VERIFIED** by static SQL inspection, and `SQL-AUD-07` is **PARTIALLY VERIFIED** — 22 pgTAP assertions are authored, **but** runtime PostgreSQL execution remains **BLOCKED** by missing local Docker/`psql`, and 5 specific behavioral tests are still missing from the test suite.)*

---

## 1. Finding-by-Finding Verification Summary

| Finding ID | Verification Status | Evidence (File & Lines) | Notes |
| :--- | :---: | :--- | :--- |
| **`SQL-AUD-03`** (`pharmacist_registry`) | **VERIFIED** *(runtime pending)* | `006:60-108` | `pharmacist_registry` `SELECT` uses `app_internal.is_super_admin()`. `support_reviewer` has **0** `SELECT` access. `public.get_assignment_conflict_summary(uuid)` checks `app_internal.is_reviewer_or_admin()` (`Forbidden` for pharmacy users), takes only an existing `p_assignment_id uuid`, and returns only `(has_active_conflict boolean, other_active_pharmacy_count integer)` — cannot enumerate arbitrary UPPC strings or reveal UPPC numbers. |
| **`SQL-AUD-02`** (Function Privileges) | **VERIFIED** *(runtime pending)* | `002:4-6, 46, 73, 93-94, 104-105, 117-118`, `003:85-86`, `006:104-105`, `008:162-163` | Internal helpers (`has_global_role`, `is_super_admin`, `is_reviewer_or_admin`, `is_pharmacy_member`) live in non-PostgREST-exposed `app_internal` schema (`REVOKE ALL FROM PUBLIC, anon; GRANT USAGE TO authenticated`). Trigger funcs (`set_updated_at`, `handle_new_user`) revoked from `PUBLIC, anon, authenticated`. `anon` RLS policies on `platform_settings`, `medicine_categories`, `medicines` split cleanly so `anon` never invokes `app_internal` functions. |
| **`SQL-AUD-04`** (`publish_stock_snapshot` Audit) | **VERIFIED** *(concurrency runtime-blocked)* | `008:63-163` | `publish_stock_snapshot(uuid)` checks `auth.uid()`, active membership, `FOR UPDATE` row lock, `approved_active` status, flips `is_current = false` (guarded by `uq_stock_snapshot_current_per_pharmacy`), inserts snapshot + items, updates `last_stock_published_at`, and inserts `stock.published` into `public.audit_logs` in the **same** transaction (any failure rolls back all writes). Internal actor IDs excluded from `public_published_stock`. |
| **`SQL-AUD-01`** (Public Views) | **VERIFIED** *(runtime pending)* | `010:4-136` | `'temporarily_unpublished'` excluded from `public_pharmacy_profiles` and `public_pharmacy_slug_redirects`. `legal_name` omitted from `public_pharmacy_profiles`; `district`/`city` masked to `NULL` unless `approved_active`. `issued_on` and `retention_due_on` omitted from `public_pharmacy_licences`. Base tables `pharmacies`, `pharmacy_licences`, `stock_publication_snapshots`, `stock_snapshot_items` have 0 `anon` `SELECT`. |
| **`SQL-AUD-04b`** (Storage UUID Validation) | **VERIFIED** *(runtime pending)* | `010:151-177` | `name NOT LIKE '%..%'` and strict canonical UUID regex `^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$` evaluated **before** `::uuid` cast. `public_media` has 0 client write policies (`AUD-2B-07`). |
| **`SQL-AUD-05`** (`platform_settings`) | **VERIFIED** *(runtime pending)* | `002:136-147` | `GRANT UPDATE (value, updated_by)` + `WITH CHECK (app_internal.is_super_admin() AND updated_by = auth.uid())` prevents actor spoofing and protects `is_public`. |
| **`SQL-AUD-06`** (`user_profiles` Lifecycle) | **VERIFIED** *(runtime pending)* | `002:56-74` | `app_internal.handle_new_user()` (`SECURITY DEFINER`, `SET search_path = public, auth`, `REVOKE ALL FROM PUBLIC, anon, authenticated`) populates `id`, `full_name` (never `role`!), and `'active'` with `ON CONFLICT (id) DO NOTHING`. Fails atomically with `auth.users` signup on unexpected DB error. |
| **`SQL-AUD-07`** (pgTAP Test Suite) | **PARTIALLY VERIFIED** | `supabase/tests/01_rls_and_integrity_tests.sql` | 22 structural & JWT-impersonated assertions are well-formed, **but** 5 behavioral tests remain missing (Sec. 5) AND runtime execution is **BLOCKED** without Docker/`psql`. |

---

## 2. Function Privilege Matrix (Verified from `002`–`008`)

| Function | Schema | `SECURITY DEFINER` | `search_path` | PostgREST RPC? | `PUBLIC` | `anon` | `authenticated` |
| :--- | :--- | :---: | :--- | :---: | :---: | :---: | :---: |
| `set_updated_at()` | `public` | No | `public` | Trigger | Revoked | Revoked | Revoked |
| `handle_new_user()` | `app_internal` | Yes | `public, auth` | Trigger | Revoked | Revoked | Revoked |
| `has_global_role(global_role)` | `app_internal` | Yes | `public, auth` | **No** (non-exposed schema) | Revoked | Revoked | Execute (RLS) |
| `is_super_admin()` | `app_internal` | Yes | `public, auth` | **No** | Revoked | Revoked | Execute (RLS) |
| `is_reviewer_or_admin()` | `app_internal` | Yes | `public, auth` | **No** | Revoked | Revoked | Execute (RLS) |
| `is_pharmacy_member(uuid, ...)` | `app_internal` | Yes | `public, auth` | **No** | Revoked | Revoked | Execute (RLS) |
| `get_assignment_conflict_summary(uuid)` | `public` | Yes | `public, auth` | Yes (role-checked) | Revoked | Revoked | Execute |
| `publish_stock_snapshot(uuid)` | `public` | Yes | `public, auth` | Yes (membership-checked) | Revoked | Revoked | Execute |

---

## 3. Public View & Storage Review
- **View Security:** `public_*` views default to `security_invoker = false` (view owner), intentionally enabling curated `anon` reads across `approved_active` records without exposing base tables (`pharmacies`, `stock_publication_snapshots`, `stock_snapshot_items`, `documents`) or internal actor UUIDs.
- **Storage Security:** `private_docs` (`public: false`, 5 MB, PDF/JPG/PNG) enforces strict UUID prefix + `NOT LIKE '%..%'` + active membership (`owner`/`admin` insert; member or reviewer/admin select). `public_media` (`public: true`, 2 MB, JPG/PNG/WEBP) has **zero** client `INSERT`/`UPDATE`/`DELETE` policies.

---

## 4. Test-by-Test Assessment (`01_rls_and_integrity_tests.sql`)

| Assertions | Claimed Behavior | Assessment |
| :---: | :--- | :--- |
| **1–7** | Structural RLS count (20), `anon` base-table denials, `anon` complaint/privacy insert denial, column-level `UPDATE` denials, `anon` function execute denials, `audit_logs` immutability, public view column omissions | **Sound** (metadata/privilege assertions) |
| **8–9** | `handle_new_user()` trigger creates 4 profiles; `temporarily_unpublished` hidden from `public_pharmacy_profiles` | **Sound** |
| **10–16** | Pharmacy A owner (`SET LOCAL ROLE authenticated` + JWT claims): 0 rows for Pharmacy B, `42501` on `status` update, cross-tenant publish rejected, own publish + `stock.published` audit log succeeds, 0 rows in `pharmacist_registry`, duplicate active UPPC rejected `23505` | **Sound** *(verify `23505` / `42501` SQLSTATEs in live run)* |
| **17–19** | `support_reviewer` sees 0 rows in `pharmacist_registry` & can call `get_assignment_conflict_summary`; `super_admin` sees 1 row | **Sound** |
| **20** | Cross-tenant `document_id` fails composite FK `23503` | **Sound** |
| **21–22** | Malformed 36-char Storage path fails closed (`42501`, no `22P02`); direct `public_media` insert fails (`42501`) | **Sound** |

---

## 5. Missing Test Coverage & Minor Observations
1. **No genuine multi-connection concurrency test** for `publish_stock_snapshot(uuid)` (impossible inside a single rolled-back pgTAP transaction — requires parallel clients in Node/Vitest against local Postgres).
2. **No negative `get_assignment_conflict_summary(uuid)` test** verifying an ordinary `pharmacy_owner` receives `Forbidden`.
3. **No `platform_settings` `updated_by` spoof test (`SQL-AUD-05`)** verifying `super_admin` passing another user's UUID fails `42501`.
4. **No audit-failure rollback test** proving `publish_stock_snapshot` rolls back snapshot writes if `audit_logs` insert fails.
5. **No positive `private_docs` Storage upload/read or cross-tenant `private_docs` read test** (only negative malformed path & `public_media` tested).
6. **Minor SQL hygiene:** In `007:66, 85`, `FOR ALL` on `medicine_categories` / `medicines` relies on `REVOKE DELETE` rather than explicit `FOR INSERT` / `FOR UPDATE` policies (safe, non-blocking).

---

## 6. Migration Integrity
- Dependency order `001` → `010` is clean and acyclic; no contradictory grants/policies detected.
- **Runtime Tests Still Required:** Execute `supabase db reset && supabase test db` plus a 2-connection concurrent `publish_stock_snapshot` test in a Docker-enabled environment before pushing to any remote database.

---

## 7. Strict Confirmations
- **Zero existing files modified** (`docs/discovery/`, `docs/architecture/`, `docs/development/`, `supabase/migrations/`, `supabase/tests/`, `scripts/` untouched).
- **Zero SQL executed**, zero Supabase connections, zero Docker/package installs, zero commits/pushes, zero deployments.

**STOP:** Phase 2B.2.1 independent verification complete. Awaiting explicit approval from **VinayakAI**.
