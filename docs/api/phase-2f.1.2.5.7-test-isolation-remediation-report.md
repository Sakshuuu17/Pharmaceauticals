# Phase 2F.1.2.5.7 — Test Isolation Remediation Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Committed HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.5.7 — Test Isolation Remediation (`CLS-AUD-01`, `CLS-AUD-02`)  
**Overall Verdict:** **`PASS`**  
**Date:** December 24, 2026  

---

## 1. Exact Changed Files

- **Modified:** `scripts/test-public-storefront-integration.mjs`
- **Created:** `docs/api/phase-2f.1.2.5.7-test-isolation-remediation-report.md` *(this report)*

---

## 2. Before / After Behavior

- **`CLS-AUD-01` (Database State Restoration):**
  - **Before:** `test.after` hardcoded `update({ value: false })` on `platform_settings` (`client_pharmacy_slug`), clobbering `"aarogya-pharmacy-demo"` and silently ignoring restoration errors.
  - **After:** `test.before` snapshots the exact pre-test `platform_settings.value` for `client_pharmacy_slug` (failing fast if unreadable). `test.after` restores that exact original JSONB value (even when a test fails) and asserts `restoreError === null` so restoration failures are never swallowed.
- **`CLS-AUD-02` (Unsupported HTTP Method Coverage):**
  - **Before:** `POST /api/v1/public/storefront` (`405`) was only verified manually during the Phase 2F.1.2.5.6 audit.
  - **After:** `scripts/test-public-storefront-integration.mjs` sends `POST /api/v1/public/storefront` with a JSON body (`{ slug: "other-tenant-..." }`) and asserts HTTP `405` with zero tenant slug leakage in the response body.

---

## 3. Verification Commands & Results (0 Failed, 0 Skipped)

| Check | Command | Result |
| --- | --- | --- |
| **Storefront Integration (`1/1`)** | `node --test scripts/test-public-storefront-integration.mjs` *(against `next start -p 3099` + `127.0.0.1:55321`)* | **PASS** (`1/1`) |
| **Automatic DB Restoration Check** | `docker exec -i supabase_db_pharmasite-local psql ... WHERE key = 'client_pharmacy_slug'` + live `GET /api/v1/public/storefront` | **PASS** (`"aarogya-pharmacy-demo"`, `POST_TEST_AAROGYA_AUTOMATIC_RESTORATION_PASS`) |
| **Directory Retirement (`1/1`)** | `node --test scripts/test-public-directory-integration.mjs` | **PASS** (`1/1`) |
| **Profile & Concurrency (`1/1`)** | `node --test scripts/test-profile-and-concurrency.mjs` | **PASS** (`1/1`) |
| **Unit & Guard Suite (`26/26`)** | `node --import ./scripts/register-test-hooks.mjs --test ...` (`7` files) | **PASS** (`26/26`) |
| **pgTAP (`44/44`)** | `supabase test db` | **PASS** (`44/44`) |
| **Storage HTTP (`6/6`) & Stock Concurrency** | `node scripts/test-storage-http-api.mjs && node scripts/test-stock-concurrency.mjs` | **PASS** (`6/6` Storage, `2/2` stock) |
| **Migration Validator, Format, Lint, Typecheck, Build** | `node scripts/validate-migrations.mjs`, `npm run format:check`, `npm run lint`, `npm run typecheck`, `npx next build --webpack` | **PASS** (`0`, `15` migrations, `20/20` RLS) |

---

## 4. Remaining Limitations & Non-Mutation Confirmation

- **Remaining Limitations:** Note that if `platform_settings.client_pharmacy_slug` starts as SQL/JSONB `'null'::jsonb` (unseeded fresh DB), PostgREST `supabase-js` `.update({ value: null })` maps JS `null` to SQL `NULL` on a `NOT NULL` `jsonb` column; once seeded (`"aarogya-pharmacy-demo"` or `false`), `supabase-js` restores the exact value cleanly. Live Upstash Redis, Vercel Edge, and production Supabase remain unverified locally.
- **Non-Mutation Confirmation:** Zero changes to application source, SQL, migrations, `.env*`, `supabase/demo-seed.local.sql`, `AGENTS.md`, `src/lib/validation/public.ts`, or production Supabase; zero commits, pushes, or deployments.
