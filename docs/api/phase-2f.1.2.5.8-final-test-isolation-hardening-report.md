# Phase 2F.1.2.5.8 — Final Test Isolation & HTTP Contract Hardening Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Committed HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.5.8 — Final Test Isolation & HTTP Contract Hardening  
**Overall Verdict:** **`PASS`**  
**Date:** December 24, 2026  

---

## 1. Changed Files

- **Modified:** `scripts/test-public-storefront-integration.mjs`
- **Created:** `docs/api/phase-2f.1.2.5.8-final-test-isolation-hardening-report.md` *(this report)*

---

## 2. JSONB Restoration Hardening & Verification

- **Mechanism:** `test.before` snapshots `platform_settings.value` for `key = 'client_pharmacy_slug'`. In `test.after`, when `originalClientSlugValue === null`, restoration executes `UPDATE public.platform_settings SET value = 'null'::jsonb WHERE key = 'client_pharmacy_slug';` via `docker exec -i supabase_db_pharmasite-local psql ...` (avoiding PostgREST mapping JS `null` to SQL `NULL` on a `NOT NULL` `jsonb` column); for non-null JSONB values (`false` or string slugs), restoration uses `admin.from('platform_settings').update(...)`. Any restoration error fails `assert.equal(restoreError, null)`.
- **Three-State Restoration Evidence (All Passed):**
  1. Initial `'null'::jsonb` -> `RESTORE_FROM_NULL=null:true` (`jsonb_typeof(value) = 'null'` and `value IS NOT NULL`).
  2. Initial `'false'::jsonb` -> `RESTORE_FROM_FALSE=boolean:false`.
  3. Initial `'"aarogya-pharmacy-demo"'::jsonb` -> `RESTORE_FROM_DEMO=string:"aarogya-pharmacy-demo"`.

---

## 3. Complete `POST /api/v1/public/storefront` Assertions & DB Evidence

- **HTTP Assertions:** Asserts `405 Method Not Allowed`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, empty body (`""`), and zero tenant slug (`CONFIGURED_SLUG`, `other-tenant-...`) leakage. *(Note: Because `route.ts` exports `GET` only and `route.ts` was not modified per Phase 2F.1.2.5.8 boundaries, Next.js App Router returns its built-in empty `405` without a custom JSON error body or `Cache-Control: no-store` header.)*
- **Database-Query & Mutation Evidence:** Snapshots `pg_stat_clear_snapshot()` + `pg_stat_get_numscans` and tuple insert/update/delete counters on `public.pharmacies` and `public.platform_settings` immediately before and after `POST /api/v1/public/storefront`, asserting `afterPostStats === beforePostStats` (zero scans and zero mutations).

---

## 4. Full Regression Verification (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| **Storefront Integration (`3` initial states: `null`, `false`, `aarogya-pharmacy-demo`)** | **PASS** (`1/1` each, `3/3` total) |
| **Live Demo Usability After All Tests** | **PASS** (`DEMO_USABLE_AFTER_ALL_TESTS=PASS` — `GET /api/v1/public/storefront` -> `200`, `aarogya-pharmacy-demo`) |
| **Directory Retirement (`1/1`) & Profile/Concurrency (`1/1`)** | **PASS** (`1/1`, `1/1`) |
| **Unit & Guard Suite (`7` files)** | **PASS** (`26/26`) |
| **pgTAP (`supabase test db`)** | **PASS** (`44/44`) |
| **Storage HTTP (`6/6`) & Stock Concurrency (`2/2`)** | **PASS** (`6/6`, `2/2`) |
| **Migration Validator, Format, Lint, Typecheck, Production Build** | **PASS** (`0`, `15` migrations, `20/20` RLS) |

---

## 5. Git Status & Non-Mutation Confirmation

- **Branch / HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`
- **Non-Mutation Confirmation:** Zero changes to application code, API contracts, migrations, RLS, RPCs, `.env*`, `supabase/demo-seed.local.sql`, `AGENTS.md`, `src/lib/validation/public.ts`, or production Supabase; zero commits, pushes, or deployments.
