# Phase 2B.2 — Database Security Corrections Report

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 24, 2026  
**Source Audit:** [phase-2b.1.1-independent-sql-audit-report.md](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/database/phase-2b.1.1-independent-sql-audit-report.md)  
**Executive Verdict:** **`CONDITIONAL PASS`** *(All 7 security findings `SQL-AUD-01` through `SQL-AUD-07` are implemented in local SQL migrations, pgTAP tests, and static validation, **but remain `IMPLEMENTED, NOT RUNTIME-VERIFIED` for PostgreSQL runtime behavior because Docker and `psql` are unavailable locally**.)*

---

## 1. Resolution Status of Every Audit Finding

> **Status Discipline:** Runtime SQL/RLS/concurrency behavior is marked **`IMPLEMENTED, NOT RUNTIME-VERIFIED`** until executed against live PostgreSQL (`supabase db reset && supabase test db`).

| Finding ID | Orig. Sev. | Resolution Status | Exact Files Changed | Summary of Correction |
| :--- | :---: | :---: | :--- | :--- |
| **`SQL-AUD-03`** | **High** | **IMPLEMENTED, NOT RUNTIME-VERIFIED** | `006:60-108`, `rls-test-matrix.md:23` | Restricted `pharmacist_registry` `SELECT` strictly to `app_internal.is_super_admin()`. Added scoped `public.get_assignment_conflict_summary(uuid)` returning only `(has_active_conflict, other_active_pharmacy_count)` for an existing assignment ID (never accepts or returns UPPC numbers). |
| **`SQL-AUD-02`** | **High** | **IMPLEMENTED, NOT RUNTIME-VERIFIED** | `002:4-147`, `003:65-120`, `004`–`009` | Moved internal RLS helpers (`has_global_role`, `is_super_admin`, `is_reviewer_or_admin`, `is_pharmacy_member`) into non-PostgREST-exposed **`app_internal`** schema, revoked `PUBLIC` & `anon` `EXECUTE` on all helpers + `set_updated_at()`, and split `anon` vs `authenticated` `SELECT` policies on `platform_settings`, `medicine_categories`, and `medicines`. |
| **`SQL-AUD-04`** | **High** | **IMPLEMENTED, NOT RUNTIME-VERIFIED** | `008:63-163` | Added atomic `INSERT INTO public.audit_logs` (`action = 'stock.published'`, `actor_user_id = auth.uid()`, `actor_role`, `pharmacy_id`, `entity_id = v_snapshot_id`) inside `publish_stock_snapshot(uuid)`'s single transaction; kept `published_by`/`actor_user_id` excluded from `public_published_stock`. |
| **`SQL-AUD-01`** | **High** | **IMPLEMENTED, NOT RUNTIME-VERIFIED** | `010:4-70` | Excluded `'temporarily_unpublished'` from `public_pharmacy_profiles` and `public_pharmacy_slug_redirects`; masked `district`/`city` unless `approved_active`; removed `legal_name` from `public_pharmacy_profiles` and `issued_on`/`retention_due_on` from `public_pharmacy_licences` pending legal review (`OQ-03`). |
| **`SQL-AUD-04b`** | **Medium** | **IMPLEMENTED, NOT RUNTIME-VERIFIED** | `010:151-177` | Replaced permissive `^[0-9a-f-]{36}$` with strict canonical UUID regex `^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$` plus `name NOT LIKE '%..%'` before `::uuid` cast. |
| **`SQL-AUD-05`** | **Medium** | **IMPLEMENTED, NOT RUNTIME-VERIFIED** | `002:143-147` | Enforced `WITH CHECK (app_internal.is_super_admin() AND updated_by = auth.uid())` on `platform_settings_update_super_admin`. |
| **`SQL-AUD-06`** | **Medium** | **IMPLEMENTED, NOT RUNTIME-VERIFIED** | `002:56-74` | Added atomic `app_internal.handle_new_user()` `AFTER INSERT ON auth.users` trigger (`SECURITY DEFINER`, `SET search_path = public, auth`, `ON CONFLICT (id) DO NOTHING`, `REVOKE ALL FROM PUBLIC`). |
| **`SQL-AUD-07`** | **Medium** | **IMPLEMENTED, NOT RUNTIME-VERIFIED** | `supabase/tests/01_rls_and_integrity_tests.sql` | Expanded pgTAP suite from 12 static checks to **22 assertions** including JWT-impersonated tenant isolation, `status` update denial, `pharmacist_registry` isolation, duplicate UPPC rejection, atomic `stock.published` audit check, composite FK `23503`, and malformed Storage path `42501`. |

*Migration Strategy Note:* Because `001`–`010` have **not** been pushed to any remote database or committed to Git, updating `002`–`010` directly in-place keeps the initial migration history clean without contradictory `002`+`011` grants.

---

## 2. Function Execution Privilege Matrix

| Function | Schema | `SECURITY DEFINER`? | Exposed via PostgREST RPC? | `EXECUTE` Granted To | Purpose |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `set_updated_at()` | `public` | No | No (trigger) | **None** (`REVOKED` from `PUBLIC, anon, authenticated`) | Timestamp trigger |
| `handle_new_user()` | `app_internal` | **Yes** | **No** (non-exposed schema) | **None** (`REVOKED` from `PUBLIC, anon, authenticated`) | `auth.users` → `user_profiles` trigger |
| `has_global_role(global_role)` | `app_internal` | **Yes** | **No** | `authenticated` (RLS only) | Global role check |
| `is_super_admin()` | `app_internal` | **Yes** | **No** | `authenticated` (RLS only) | Super Admin check |
| `is_reviewer_or_admin()` | `app_internal` | **Yes** | **No** | `authenticated` (RLS only) | Admin / reviewer check |
| `is_pharmacy_member(uuid, ...)` | `app_internal` | **Yes** | **No** | `authenticated` (RLS only) | Tenant membership check |
| `get_assignment_conflict_summary(uuid)` | `public` | **Yes** | Yes (auth-gated) | `authenticated` (`is_reviewer_or_admin()` checked inside) | Scoped boolean/count conflict flag |
| `publish_stock_snapshot(uuid)` | `public` | **Yes** | Yes (auth-gated) | `authenticated` (membership + `approved_active` checked inside) | Atomic stock publish + `audit_logs` |

---

## 3. Public-View Disclosure Decisions & Unresolved Legal Questions
- `legal_name`, `issued_on`, and `retention_due_on` are **withheld from public views** until signed UP FSDA primary circular(s) (`OQ-03`) and legal counsel explicitly confirm whether public disclosure is mandated.
- `temporarily_unpublished` pharmacies are **excluded** from `public_pharmacy_profiles` and `public_pharmacy_slug_redirects`.
- `suspended` and `permanently_closed` pharmacies expose only `{ id, slug, display_name, status }` for neutral QR-landing status notices.

---

## 4. Local Validation Commands & Results

| Command | Result | Notes |
| :--- | :---: | :--- |
| `node scripts/validate-migrations.mjs` | **PASS (exit 0)** | Verified 10/10 migrations, 20/20 RLS tables, and all Phase 2B.2 audit controls |
| `npm run format:check` | **PASS (exit 0)** | Prettier check passed |
| `npm run lint` | **PASS (exit 0)** | ESLint passed (0 errors, 0 warnings) |
| `npm run typecheck` | **PASS (exit 0)** | `tsc --noEmit` passed (0 errors) |
| Secret Scan (`grep`) | **PASS (exit 0)** | `No secrets found` |
| `supabase db reset` / `supabase test db` | **NOT EXECUTED** | **Docker & `psql` unavailable locally** — live SQL & concurrency tests remain outstanding |

---

## 5. Confirmations & Recommended Next Phase
- **Production Supabase (`flqlisjpwtfgykqnffrf`):** **Untouched** (`0` migrations pushed, `0` queries, `0` data/users modified).
- **Deployments / Git:** **Untouched** (`0` Vercel deploys, `0` Git commits, `0` GitHub pushes; changes remain local and uncommitted).
- **Recommended Next Step:** Run `supabase db reset && supabase test db` in a Docker-enabled environment (or CI runner) to runtime-verify all 22 pgTAP assertions and concurrent `publish_stock_snapshot` behavior prior to Phase 2B.3 / Phase 2C.

**STOP:** Phase 2B.2 complete. Awaiting explicit approval from **VinayakAI**.
