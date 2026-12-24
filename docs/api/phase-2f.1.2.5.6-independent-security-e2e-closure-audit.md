# Phase 2F.1.2.5.6 — Independent Security & E2E Closure Audit

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Committed HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Audit Mode:** Strictly Read-Only Independent Audit *(zero source, SQL, migration, test, or config edits)*  
**Date:** December 24, 2026  

---

## 1. Executive Verdict

**Verdict:** **`CONDITIONAL PASS`**

Zero `CRITICAL`, `HIGH`, or `MEDIUM` security defects were found. Effective PostgreSQL privileges, `SECURITY DEFINER` hardening (`SET search_path = ''`, `postgres` ownership, `service_role`-only `EXECUTE`), server-only `CLIENT_PHARMACY_SLUG` enforcement, singleton `GET /api/v1/public/storefront`, `410 ENDPOINT_RETIRED` directory retirement, and `no-store` caching are independently verified against live local PostgreSQL and Next.js. **Safe to close at the local implementation level.** Two `LOW` test-hygiene/coverage items (`CLS-AUD-01`, `CLS-AUD-02`) and one `INFO` workspace note (`CLS-AUD-03`) are documented below.

---

## 2. Findings

| ID | Severity | Location | Impact & Remediation |
| --- | :---: | :--- | :--- |
| **`CLS-AUD-01`** | **LOW** | `scripts/test-public-storefront-integration.mjs:27-30` | **State Clobbering in `test.after`:** Hardcodes `value: false` for `platform_settings.client_pharmacy_slug` instead of restoring the pre-test value (`aarogya-pharmacy-demo`). **Remediation:** Snapshot and restore the prior `client_pharmacy_slug` value in `test.after`. |
| **`CLS-AUD-02`** | **LOW** | `scripts/test-public-storefront-integration.mjs` | **Minor HTTP Integration Coverage Gaps:** `permanently_closed` redaction and missing/malformed `CLIENT_PHARMACY_SLUG` (`503`) are verified in unit tests (`test-public-storefront-unit.mjs`, `test-storefront-config-unit.mjs`), and `temporarily_unpublished` is verified in pgTAP (`01_rls_and_integrity_tests.sql`), rather than in `test-public-storefront-integration.mjs`; `POST` `405` on `/storefront` was verified manually in this audit (`AUDIT_E2E_GET_200_POST_405_PASS`) but is not yet codified in `test-public-storefront-integration.mjs`. |
| **`CLS-AUD-03`** | **INFO** | `AGENTS.md`, `src/lib/validation/public.ts` | Pre-existing untracked `AGENTS.md` and unused Phase 2F.1.1 `src/lib/validation/public.ts` remain in working tree. **Remediation:** Clean up or explicitly stage/ignore during Git closure. |

---

## 3. Independent Test Evidence Matrix

| Case / Check | Exact Command / Procedure | Expected | Actual | Status | Mode |
| :--- | :--- | :--- | :--- | :---: | :---: |
| **Effective RPC & 5-View Grants** | `docker exec -i supabase_db_pharmasite-local psql ... pg_proc & pg_class` | `postgres` owner, `prosecdef=t`, `search_path=""`, `anon/auth=f`, `sr=t`; 5 views `anon/auth=f` | Exact match (`1` RPC row, `5` view rows) | **PASS** | Manual SQL |
| **pgTAP RLS & Privilege Suite** | `supabase test db` (`01_rls_and_integrity_tests.sql`) | `44/44` pass (incl. M015 `42501` & test 41 reset) | `44/44` passed | **PASS** | Automated |
| **Unit & Guard Suite (`7` files)** | `node --import ./scripts/register-test-hooks.mjs --test ...` | `26/26` pass (`503` missing/malformed slug, `410` directory, `120/min`, `permanently_closed`) | `26/26` passed | **PASS** | Automated |
| **Live Aarogya E2E + `POST 405`** | `next start -p 3098` (`.env.local`) -> `GET` & `POST /api/v1/public/storefront` | `GET` `200`, `POST` `405` | `AUDIT_E2E_GET_200_POST_405_PASS` | **PASS** | Manual HTTP |
| **Storefront Integration** | `node --test scripts/test-public-storefront-integration.mjs` (`127.0.0.1:3099`) | `1/1` pass (mismatch `503`, `200` allowlist, `?slug` `400`, img `200`/`404`, `suspended`, `draft`, `429`) | `1/1` passed | **PASS** | Automated |
| **Directory Retirement Integration** | `node --test scripts/test-public-directory-integration.mjs` | `1/1` pass (`410 ENDPOINT_RETIRED`, `POST 405`, `429`) | `1/1` passed | **PASS** | Automated |
| **Profile & Concurrency** | `node --test scripts/test-profile-and-concurrency.mjs` | `1/1` pass (`anonClient` `42501` on `public_pharmacy_profiles`) | `1/1` passed | **PASS** | Automated |
| **Storage HTTP & Stock Concurrency** | `node scripts/test-storage-http-api.mjs && node scripts/test-stock-concurrency.mjs` | `6/6` Storage + `2/2` concurrent stock | Exact match | **PASS** | Automated |
| **Format, Lint, Typecheck, Migrations, Build** | `npm run format:check && npm run lint && npm run typecheck && node scripts/validate-migrations.mjs && npx next build --webpack` | Exit `0`, `15` migrations, `20/20` RLS | All passed (`0`) | **PASS** | Automated |

---

## 4. Confirmed vs. Unverified Infrastructure & Local DB State

- **Locally Verified:** PostgreSQL `15` (`127.0.0.1:55322`), Supabase Auth/Storage (`127.0.0.1:55321`), Next.js `16.5.3` (`next start`), local dev rate limiter (`429`), `VERCEL_ENV=production` fail-closed `503`, `supabase/demo-seed.local.sql` guard & idempotency, and `.env.local` gitignore isolation.
- **Unverified Locally (Requires Deployed Infra):** Live Upstash Redis REST distributed rate limiting, Vercel Edge `x-vercel-forwarded-for` header injection, and production Supabase (`flqlisjpwtfgykqnffrf.supabase.co`).
- **Local DB State Restoration:** Re-applied `supabase/demo-seed.local.sql` after `test-public-storefront-integration.mjs` (`LOCAL_DEMO_SEED_RESTORED`), leaving `Aarogya Pharmacy` (`aarogya-pharmacy-demo`) and `platform_settings` cleanly restored.

---

## 5. Git Status, Scope Review & Next Steps

- **Branch / HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`.
- **Modified (`6` files):** `.env.example`, `scripts/test-profile-and-concurrency.mjs`, `src/lib/env.server.ts`, `src/lib/security/rate-limit.ts`, `src/types/database.ts`, `supabase/tests/01_rls_and_integrity_tests.sql`.
- **Untracked Phase 2F Work:** `docs/api/`, `scripts/test-public-directory-*.mjs`, `scripts/test-public-storefront-*.mjs`, `scripts/test-storefront-config-unit.mjs`, `src/app/api/v1/public/pharmacies/`, `src/app/api/v1/public/storefront/`, `src/services/public/storefront.service.ts`, `supabase/demo-seed.local.sql`, `supabase/migrations/20261224000015_single_pharmacy_storefront_rpc.sql`.
- **Pre-existing / Leftover Untracked:** `AGENTS.md`, `src/lib/validation/public.ts`.
- **Remaining Blockers & Next Steps:** (1) Optional cleanup of `CLS-AUD-01`/`CLS-AUD-02`/`CLS-AUD-03`; (2) Git commit & push approval when ready; (3) Real client identity, Upstash Redis, Vercel Edge, and DPDP/`OQ-03` sign-off before production launch.
