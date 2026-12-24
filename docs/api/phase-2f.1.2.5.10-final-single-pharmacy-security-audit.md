# Phase 2F.1.2.5.10 — Final Single-Pharmacy Storefront Security Audit

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Committed HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Audit Mode:** Strictly Read-Only Independent Final Audit *(zero source, SQL, migration, test, or env edits)*  
**Date:** December 24, 2026  

---

## 1. Overall Verdict

**Verdict:** **`PASS`**

Phase 2F.1.2.5.1–2F.1.2.5.9 is independently verified as secure, fail-closed, and ready for local closure. Zero `CRITICAL`, `HIGH`, `MEDIUM`, or `LOW` findings remain. Two `INFO` observations (`FIN-AUD-01`, `FIN-AUD-02`) are recorded below.

---

## 2. Findings by Severity

| ID | Severity | Location | Observation & Impact |
| --- | :---: | :--- | :--- |
| **`FIN-AUD-01`** | **INFO** | `src/app/api/v1/public/storefront/route.ts:51-62` | `POST` returns explicit JSON `405 METHOD_NOT_ALLOWED` with `no-store`, `Allow: GET`, and `X-Request-Id`, whereas `PUT`/`PATCH`/`DELETE` rely on Next.js's default empty `405` (still zero DB access). No security impact; optional method-handler parity if desired later. |
| **`FIN-AUD-02`** | **INFO** | `AGENTS.md`, `src/lib/validation/public.ts` | Pre-existing untracked `AGENTS.md` and unused Phase 2F.1.1 `src/lib/validation/public.ts` remain in the working tree. Decide whether to clean up `validation/public.ts` and commit/ignore `AGENTS.md` during Git closure. |

---

## 3. Critical Verification Evidence Matrix (Items 1–12)

| # | Requirement | Verified Evidence | Status |
| :-: | :--- | :--- | :---: |
| **1** | Single configured pharmacy only | `get_configured_storefront()` (`20261224000015`) filters `p.slug = v_slug` (`platform_settings`); `storefront.service.ts:171-196` rejects `0` rows (`404`), `>1` rows (`503`), and `row.slug !== configuredSlug` (`503`). | **PASS** |
| **2** | No client-controlled tenant selection | `GET /api/v1/public/storefront` rejects any query param (`400 UNSUPPORTED_FILTER`); `POST` never parses request body; `CLIENT_PHARMACY_SLUG` is `server-only` (`src/lib/env.server.ts:1`). | **PASS** |
| **3** | RPC restricted to `service_role` | Live `pg_proc`: `owner = postgres`, `prosecdef = t`, `proconfig = {"search_path=\"\""}`, `anon_exec = f`, `auth_exec = f`, `sr_exec = t`. pgTAP tests 37–39 pass (`42501`). | **PASS** |
| **4** | Five public views deny `anon`/`authenticated` | Live `pg_class`: `anon_select = f`, `auth_select = f`, `sr_select = t` on all 5 `public_*` views; pgTAP tests 34–36 & `test-profile-and-concurrency.mjs:381` (`42501`) pass. | **PASS** |
| **5** | Lifecycle states fail closed / redact | `suspended`/`permanently_closed` redact location/contact/hours/image/licences/pharmacists to `null`/`[]`; `draft`/`pending_review`/`temporarily_unpublished` return `404`. | **PASS** |
| **6** | Stock disabled; zero private/photo leaks | `stockEnabled: false`, `stock: []`, `stockDisclaimer: null`; `licences` & `pharmacists` sanitized; zero `id`, `legal_name`, `object_path`, or pharmacist photo URLs. | **PASS** |
| **7** | `GET` & `POST` contracts & headers | `GET` (`200`) & `POST` (`405 METHOD_NOT_ALLOWED`) return `{ error }` / allowlist JSON with `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma`, `Expires`, `X-Content-Type-Options: nosniff`, `X-Request-Id`. | **PASS** |
| **8** | `POST` never queries/mutates DB | `pg_stat_clear_snapshot()` + `pg_stat_get_numscans` & tuple counters before/after `POST` assert `afterPostStats === beforePostStats`. | **PASS** |
| **9** | Retired directory cannot enumerate | `GET /api/v1/public/pharmacies` returns `410 ENDPOINT_RETIRED` with zero DB queries/records (`directory.service.ts` removed); `POST` returns `405`. | **PASS** |
| **10** | Local seed guard & 3-state restoration | `supabase/demo-seed.local.sql` aborts without `pharmasite.local_demo_seed = 'true'` or on non-local host/DB; 3-state JSONB restoration (`null`, `false`, `"aarogya-pharmacy-demo"`) verified. | **PASS** |
| **11** | Rate limiting & infra boundary | `public_storefront` (`120/60s`) & `public_directory` (`60/60s`) verified locally (`429`) + `VERCEL_ENV=production` fail-closed (`503`). Live Upstash Redis & Vercel Edge unverified locally. | **PASS** *(Local)* |
| **12** | Unintended scope / secrets check | `.env.local` is gitignored; `.env.example` has empty `CLIENT_PHARMACY_SLUG=`; `git diff --stat` confirms zero unintended changes or secrets. | **PASS** |

---

## 4. Independently Reproduced Test Results (0 Failed, 0 Skipped)

- `node --import ./scripts/register-test-hooks.mjs --test ...` (`7` unit/guard files): **`26/26` PASS**
- `supabase test db` (`01_rls_and_integrity_tests.sql`): **`44/44` PASS**
- `node --test scripts/test-public-storefront-integration.mjs`: **`1/1` PASS**
- `node --test scripts/test-public-directory-integration.mjs`: **`1/1` PASS**
- `node --test scripts/test-profile-and-concurrency.mjs`: **`1/1` PASS**
- `node scripts/test-storage-http-api.mjs && node scripts/test-stock-concurrency.mjs`: **`6/6` Storage PASS**, **`2/2` Stock PASS**
- Live `Aarogya Pharmacy` check (`GET /api/v1/public/storefront`): **`AUDIT_2510_LIVE_AAROGYA_PASS`**
- `node scripts/validate-migrations.mjs`, `npm run format:check`, `npm run lint`, `npm run typecheck`, `npx next build --webpack`: **PASS** (`0`, `15` migrations, `20/20` RLS tables)

---

## 5. Production Limitations, Git Status & Remaining Blockers

- **Unverified Production Infrastructure:** Live Upstash Redis REST (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`), Vercel Edge (`x-vercel-forwarded-for`), and production Supabase (`flqlisjpwtfgykqnffrf.supabase.co`).
- **Git Status:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`; `6` modified tracked files (`.env.example`, `scripts/test-profile-and-concurrency.mjs`, `src/lib/env.server.ts`, `src/lib/security/rate-limit.ts`, `src/types/database.ts`, `supabase/tests/01_rls_and_integrity_tests.sql`) + untracked Phase 2F deliverables (`docs/api/`, `scripts/test-public-*.mjs`, `scripts/test-storefront-config-unit.mjs`, `src/app/api/v1/public/`, `src/lib/validation/public.ts`, `src/services/public/`, `supabase/demo-seed.local.sql`, `supabase/migrations/20261224000015_single_pharmacy_storefront_rpc.sql`, `AGENTS.md`).
- **Exact Remaining Blockers:** (1) Real commissioning client pharmacy legal entity, verified licences, and production `CLIENT_PHARMACY_SLUG`; (2) Live Upstash Redis, Vercel Edge, and production Supabase migration rollout; (3) DPDP / `OQ-03` legal sign-off before enabling pharmacist photos or public stock; (4) Explicit user approval for Git commit/push.
