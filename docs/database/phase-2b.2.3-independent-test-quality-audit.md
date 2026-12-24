# Phase 2B.2.3 — Independent Test Quality Audit Report

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 24, 2026  
**Audit Type:** Strictly Read-Only Independent Test Quality Audit *(Zero existing files modified; zero SQL/tests executed)*  
**Overall Verdict:** **`FAIL (DEFECTS FOUND — FIX BEFORE RUNNING LIVE TESTS)`** *(Independent inspection uncovered **4 real test defects**, including a pgTAP plan count mismatch `33 vs 32`, an illegal `pg_temp` trigger on a permanent table, a broken `ON DELETE RESTRICT` cleanup in the concurrency harness, and unchecked `signInWithPassword` errors.)*

---

## 1. Area-by-Area Audit Classification

| Audit Area | Classification | Summary |
| :--- | :---: | :--- |
| **1. pgTAP Plan vs Assertion Count** | **DEFECT FOUND** | `SELECT plan(33);` (`01_rls_and_integrity_tests.sql:10`), **but only 32 assertions exist** — pgTAP will fail with *"planned 33 tests but ran 32"* (`TQA-01`). |
| **2. Structural & Role Assertions (1–17, 21–26)** | **VERIFIED BY INSPECTION** *(Reqs. runtime)* | SQLSTATEs (`42501`, `23505`, `23503`, `P0001`), JWT claim switches, and `RESET ROLE` hygiene are sound. |
| **3. `pg_temp` Audit Failure Trigger (`192–225`)** | **DEFECT FOUND** | `CREATE TRIGGER ... ON public.audit_logs ... EXECUTE FUNCTION pg_temp.fail_stock_audit()` (`01_rls_and_integrity_tests.sql:192-204`) is **rejected by PostgreSQL** because triggers on permanent tables cannot reference `pg_temp` functions (`TQA-02`). |
| **4. Storage Tests (`295–347`)** | **PARTIALLY VERIFIED / REQUIRES RUNTIME VERIFICATION** | Tests exercise **database-level `storage.objects` RLS policies only**, **not** Supabase Storage HTTP API (`file_size_limit`, `allowed_mime_types`, signed URLs). Also `INSERT INTO storage.objects (bucket_id, name)` must be verified against Supabase's `storage.objects` column defaults/triggers at runtime (`TQA-03`). |
| **5. Concurrency Harness (`scripts/test-stock-concurrency.mjs`)** | **DEFECT FOUND** | Uses 2 genuinely independent `@supabase/supabase-js` clients via `Promise.all`, **but**: (a) `finally` cleanup (`125-131`) calls `deleteUser()` which **fails with `23503` `ON DELETE RESTRICT`** on `user_profiles` & `stock_publication_snapshots.published_by` and leaves test snapshots/audits behind (`TQA-04`); (b) `signInWithPassword` errors (`68-69`) are unchecked; (c) lacks a server-side overlap barrier / `stock_snapshot_items` check. |
| **6. Test Identities & Isolation** | **VERIFIED BY INSPECTION** | Uses deterministic fictional `@demo.invalid` accounts and `BEGIN ... ROLLBACK` in pgTAP. |

---

## 2. Exact Defects Found

| Finding ID | Severity | File & Line(s) | Exact Defect | Required Fix *(Do Not Auto-Apply)* |
| :--- | :---: | :--- | :--- | :--- |
| **`TQA-01`** | **High** | `supabase/tests/01_rls_and_integrity_tests.sql:10` | `SELECT plan(33);` mismatches actual **32** assertions (Sec. A: 7 + Sec. B: 2 + Sec. C: 8 + Sec. D: 3 + Sec. E: 5 + Sec. F: 7 = **32**). | Update `SELECT plan(32);` (or add 1 missing assertion, e.g., `last_stock_published_at` unchanged on rollback, and match exact count). |
| **`TQA-02`** | **High** | `supabase/tests/01_rls_and_integrity_tests.sql:192-204` | `pg_temp.fail_stock_audit()` cannot be attached as a trigger function on permanent table `public.audit_logs` in PostgreSQL. Also note `throws_ok` uses an implicit subtransaction/SAVEPOINT to test RPC rollback. | Define `public._test_fail_stock_audit()` inside the `BEGIN ... ROLLBACK` transaction, attach trigger, then `DROP TRIGGER` and `DROP FUNCTION public._test_fail_stock_audit()` cleanly. |
| **`TQA-04`** | **High** | `scripts/test-stock-concurrency.mjs:68-69, 125-131` | (1) `finally` calls `admin.auth.admin.deleteUser(uidA/B)` without deleting `stock_publication_snapshots`, `audit_logs`, and `user_profiles` created for `uidA/B` — blocked by `ON DELETE RESTRICT` FKs (`002:4`, `008:23`); (2) `signInWithPassword` errors are not checked (would silently run as `anon`). | Check `signInWithPassword` errors; in `finally`, delete test `stock_snapshot_items`, `stock_publication_snapshots`, `audit_logs`, `pharmacy_memberships`, `user_profiles` scoped to `[uidA, uidB]` (or reset test pharmacy) before `deleteUser()`, or use a dedicated disposable concurrency pharmacy ID. |
| **`TQA-03`** | **Medium** | `supabase/tests/01_rls_and_integrity_tests.sql:295-347`, `docs/database/phase-2b.2.2-test-coverage-completion-report.md:19` | Storage tests only test SQL `storage.objects` RLS, not Storage HTTP API upload/download, `file_size_limit`, or `allowed_mime_types`. | Clarify wording in docs (*"database-layer `storage.objects` RLS tests"*) and add a Storage HTTP API integration test in Phase 2D/2H. |

---

## 3. Additional Missing Assertions Noted
1. Task 3 (`01_rls_and_integrity_tests.sql:214-224`) checks snapshot count and audit row count after failed publish, **but does not explicitly assert `pharmacies.last_stock_published_at` did not advance**.
2. `01_rls_and_integrity_tests.sql` does not assert `get_assignment_conflict_summary` fails when called with a non-existent or cross-tenant ID by a `pharmacy_owner` (already covered by `is_reviewer_or_admin()` check, good to add explicit cross-tenant ID assertion).

---

## 4. Strict Confirmations
- **Zero existing files modified.**
- **Zero SQL or tests executed**; zero connections to production or staging; zero installs, commits, pushes, or deployments.

**STOP:** Phase 2B.2.3 independent test quality audit complete. Awaiting explicit approval from **VinayakAI** to fix `TQA-01`, `TQA-02`, `TQA-04`, and `TQA-03`.
