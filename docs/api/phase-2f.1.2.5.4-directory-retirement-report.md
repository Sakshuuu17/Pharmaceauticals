# Phase 2F.1.2.5.4 — Multi-Pharmacy Public Directory Retirement Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.5.4 — Retire the Multi-Pharmacy Public Directory  
**Overall Verdict:** **`PASS`**  
**Date:** December 24, 2026  

---

## 1. Files Changed

- **Removed:**
  - `src/services/public/directory.service.ts` — Removed unused multi-pharmacy directory query service.
- **Modified:**
  - `src/app/api/v1/public/pharmacies/route.ts` — Replaced directory query with `410 Gone` (`ENDPOINT_RETIRED`), preserving IP rate limiting (`60 req / 60s`), `X-Request-Id`, `no-store` headers, and `405` on unsupported methods.
  - `scripts/test-profile-and-concurrency.mjs` — Updated line 381 to assert `anonClient` denial (`42501`) on `public_pharmacy_profiles` and verify projection via `admin`.
  - `scripts/test-public-directory-unit.mjs` — Updated unit tests for `410 ENDPOINT_RETIRED`, `no-store` + `X-Request-Id`, `429`, and `503` fail-closed.
  - `scripts/test-public-directory-integration.mjs` — Updated HTTP integration test for `410 ENDPOINT_RETIRED`, `405` on `POST`, zero pharmacy records, and `429`.
  - `scripts/test-public-storefront-integration.mjs` — Updated `platform_settings` reset to valid JSONB `false` sentinel (`NOT NULL`-safe).
  - `docs/api/api-endpoint-inventory.md` & `docs/api/frontend-backend-integration-contract.md` — Marked `GET /api/v1/public/pharmacies` as `Retired (410)`.
- **Created:**
  - `docs/api/phase-2f.1.2.5.4-directory-retirement-report.md` *(this report)*.

---

## 2. Repository-Wide Directory Reference Audit

- **Active Runtime Behavior:** `src/app/api/v1/public/pharmacies/route.ts` (returns `410 ENDPOINT_RETIRED` only; zero DB queries, zero pharmacy records, zero filters/redirects). `src/lib/validation/public.ts` remains unused in runtime and preserved safely.
- **Test Coverage:** `scripts/test-public-directory-unit.mjs` and `scripts/test-public-directory-integration.mjs` (verify `410 ENDPOINT_RETIRED` and `405`/`429`/`503`).
- **Historical Documentation:** `docs/api/phase-2f.1.0-*` through `phase-2f.1.1.3-*` preserved as historical audit trail; `api-endpoint-inventory.md` and `frontend-backend-integration-contract.md` updated to `Retired (410)`.

---

## 3. Regression, Security & Build Verification (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| `node --import ./scripts/register-test-hooks.mjs --test scripts/test-public-directory-unit.mjs scripts/test-public-storefront-unit.mjs scripts/test-storefront-config-unit.mjs scripts/test-auth-unit.mjs scripts/test-document-unit.mjs scripts/test-guards.mjs scripts/test-onboarding-unit.mjs` | **PASS** (`26/26`) |
| `node --test scripts/test-public-directory-integration.mjs` *(against `next start -p 3098`)* | **PASS** (`1/1`) |
| `node --test scripts/test-public-storefront-integration.mjs` *(against `next start -p 3098` + `127.0.0.1:55321`)* | **PASS** (`1/1`) |
| `node --test scripts/test-profile-and-concurrency.mjs` *(against `next start -p 3098` + `127.0.0.1:55321`)* | **PASS** (`1/1`) |
| `supabase test db` (`supabase/tests/01_rls_and_integrity_tests.sql`) | **PASS** (`44/44`) |
| `node scripts/validate-migrations.mjs` | **PASS** (`15` migrations, `20/20` RLS tables) |
| `npm run format:check`, `npm run lint`, `npm run typecheck`, `npx next build --webpack` | **PASS** (`0`) |

---

## 4. Security Review & Non-Mutation Confirmation

- Zero public multi-pharmacy enumeration routes remain active (`GET /api/v1/public/pharmacies` returns `410`; all 5 `public_*` views deny `anon`/`authenticated` `SELECT` with `42501`; `GET /api/v1/public/storefront` resolves solely the configured singleton pharmacy).
- Zero new migrations, zero RLS/Storage changes, zero demo seed creation/execution, zero frontend changes, and zero commits, pushes, merges, or production Supabase operations.
