# Phase 2F.1.1.3 — Independent Re-Audit of Directory Corrections

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Audit Mode:** Strictly Read-Only Independent Re-Audit *(zero source, SQL, migration, test, or config edits)*  
**Date:** December 24, 2026  

---

## 1. Overall Verdict

**Verdict:** **`PASS`**

All Phase 2F.1.1.2 corrections (`DIR-AUD-01`, `DIR-AUD-02`) are independently verified against source code, SQL migrations, unit tests, and live HTTP/local-Supabase integration tests. `DIR-AUD-03` remains reasonably deferred with no schema changes. Zero new defects were found. **Safe to proceed to Phase 2F.1.2 (`GET /api/v1/public/pharmacies/[slug]`) upon explicit approval.**

---

## 2. Audit Scope & Baseline

- **Git Baseline:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`.
- **Working Tree:** `M src/lib/security/rate-limit.ts`, plus untracked files under `docs/api/`, `scripts/test-public-directory-*.mjs`, `src/app/api/v1/public/pharmacies/`, `src/lib/validation/public.ts`, and `src/services/public/`. All uncommitted changes were preserved untouched.
- **Public API Surface Verified:** `ls -la src/app/api/v1/public/` confirms only `documents/[id]` and `pharmacies` exist; no alternate route bypasses controlled document delivery.

---

## 3. Previous Audit Findings & Dispositions

| ID | Severity | Disposition | Independent Verification Evidence |
| --- | :---: | :---: | --- |
| **`DIR-AUD-01`** | **MEDIUM** | **Resolved** | `src/services/public/directory.service.ts` filters `.eq('status', 'approved_active')` in `defaultFetchDirectoryRows` against `public_pharmacy_profiles` (via `createSupabaseServerClient()`, zero `service_role`), and `mapDirectoryRowToPublicCard` returns `null` if `row.status !== 'approved_active'`. Confirmed across unfiltered, `q`, `type`, `district`, `city`, `pincode`, and pagination paths. |
| **`DIR-AUD-02`** | **LOW** | **Resolved** | All 8 regression cases are covered and independently reproduced (distinguishing unit/route checks from live HTTP/DB/Storage integration checks; see Section 4). |
| **`DIR-AUD-03`** | **INFO** | **Deferred** | `idx_pharmacies_status_location` (`20261224000003`) leads with `status`; pagination is bounded (`page <= 200`, `pageSize <= 50`). Deferring functional `lower(...)` indexes remains reasonable until measured data volume warrants it. |

---

## 4. Regression & Controlled Document Delivery Verification

- **Unit / Route-Level Coverage (`scripts/test-public-directory-unit.mjs`, 6/6 PASS):**
  - `mapDirectoryRowToPublicCard` excludes `suspended` and `permanently_closed` rows (`null`) and minimizes `approved_active` cards.
  - Direct `GET` handler execution verifies `503 RATE_LIMITER_UNAVAILABLE` (`VERCEL_ENV=production` without Upstash) and `500 INTERNAL_ERROR` JSON error shape plus `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`.
- **Live HTTP + Local Supabase + Private Storage Integration (`scripts/test-public-directory-integration.mjs`, 1/1 PASS; `scripts/test-document-integration.mjs`, 1/1 PASS):**
  - Excludes `permanently_closed`, `pending_review`, `suspended`, `draft`, and `temporarily_unpublished` across unfiltered, `q`, and `type=retail` queries while returning `approved_active`.
  - Verifies deterministic `slug` asc tie-breaker sorting on equal `display_name` and `last_stock_published_at` (`name_asc` and `recent_stock`).
  - Verifies promoted `public_media` storefront image delivery via `/api/v1/public/documents/[id]` (`200`, `image/png`, `no-store`) and immediate `404` denial + `storefrontImageUrl: null` after revocation.
- **Controlled Document Delivery & Regression Checks:**
  - `loadControlledPublicDocument` (`src/services/pharmacy/document.service.ts:665-724`) re-checks `public_media` (private bucket), `storefront_image_approved`, `approved`, `clean`, `is_deleted = false`, `storage_deleted_at IS NULL`, `expires_on`, and `pharmacies.status = 'approved_active'` per request.
  - `git diff src/lib/security/rate-limit.ts` confirms only `public_directory` (`60 req / 60s`) was added; all 12 existing rate-limit rules and production fail-closed behavior remain intact.

---

## 5. Independently Reproduced Checks (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| `node --import ./scripts/register-test-hooks.mjs --test scripts/test-public-directory-unit.mjs scripts/test-auth-unit.mjs scripts/test-document-unit.mjs scripts/test-guards.mjs scripts/test-onboarding-unit.mjs` | **PASS** (`24/24`) |
| `node --test scripts/test-public-directory-integration.mjs` *(against `next start -p 3097` + local Supabase `127.0.0.1:55321`)* | **PASS** (`1/1`) |
| `node --test scripts/test-document-integration.mjs` *(against `next start -p 3097` + local Supabase `127.0.0.1:55321`)* | **PASS** (`1/1`) |
| `npm run format:check`, `npm run lint`, `npm run typecheck` | **PASS** (`0`) |
| `node scripts/validate-migrations.mjs` | **PASS** (`14` migrations, `20/20` RLS tables) |
| `npx next build --webpack` | **PASS** (`0`) |

---

## 6. New Findings, Remaining Risks & Production Limitations

- **New Findings:** None (`0` Critical/High/Medium/Low).
- **Production Limitations (Unverified Locally):** Live Upstash Redis distributed rate limiting, Vercel Edge `x-vercel-forwarded-for` header behavior, and production Supabase runtime.
