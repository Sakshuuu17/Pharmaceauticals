# Phase 2F.1.1.2 — Directory Audit Corrections & Regression Verification Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.1.2 — Directory Audit Corrections & Regression Verification  
**Date:** December 24, 2026  
**Overall Verdict:** **`PASS`**  

---

## 1. Finding-by-Finding Disposition

| ID | Severity | Status | Disposition Summary |
| --- | --- | :---: | --- |
| **`DIR-AUD-01`** | **MEDIUM** | **Resolved** | `defaultFetchDirectoryRows` (`src/services/public/directory.service.ts`) now filters `.eq('status', 'approved_active')` on `public_pharmacy_profiles`, and `mapDirectoryRowToPublicCard` rejects any non-`approved_active` row as defense-in-depth. Aligns `GET /api/v1/public/pharmacies` with `docs/architecture/security-architecture.md` (`Sec. 2 & Sec. 6`) and `docs/architecture/workflow-architecture.md` (`#10`). |
| **`DIR-AUD-02`** | **LOW** | **Resolved** | Expanded `scripts/test-public-directory-unit.mjs` and `scripts/test-public-directory-integration.mjs` to cover all 8 required regression cases against the live Next.js server and local Supabase/Storage. |
| **`DIR-AUD-03`** | **INFO** | **Deferred** | Inspected `idx_pharmacies_status_location` (`20261224000003:22-23`): `status` is the leading B-tree key, `page <= 200` and `pageSize <= 50` bound output, and there is no measured performance issue or approved schema change. Deferred without adding migrations or speculative indexes. |

---

## 2. Exact Source & Test Changes

- **Modified:**
  - `src/services/public/directory.service.ts` — Added `.eq('status', 'approved_active')` in `defaultFetchDirectoryRows`; narrowed `PublicPharmacyCard.status` to `'approved_active'`; updated `mapDirectoryRowToPublicCard` to return `null` whenever `row.status !== 'approved_active'`.
  - `scripts/test-public-directory-unit.mjs` — Updated `mapDirectoryRowToPublicCard` unit test to assert `null` for `suspended` and `permanently_closed`; added route-level `GET` test verifying `503 RATE_LIMITER_UNAVAILABLE` and `500 INTERNAL_ERROR` JSON shapes and `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`.
  - `scripts/test-public-directory-integration.mjs` — Added `permanently_closed` and `pending_review` fixtures; verified `suspended`, `permanently_closed`, `pending_review`, `draft`, and `temporarily_unpublished` exclusion across unfiltered, `q`, and `type=retail` queries; added equal-`display_name` & equal-`last_stock_published_at` tie-breaker assertions (`name_asc` and `recent_stock`); added `public_media` storefront image promotion, controlled `/api/v1/public/documents/[id]` `200` delivery, and post-revocation `404` denial + `storefrontImageUrl: null` verification.
- **Created:**
  - `docs/api/phase-2f.1.1.2-directory-audit-corrections-report.md` *(this report)*.

---

## 3. Before / After Behavior

- **Before (`Phase 2F.1.1`):** `GET /api/v1/public/pharmacies` queried `public_pharmacy_profiles` without filtering `status = 'approved_active'`, so `suspended` and `permanently_closed` pharmacies appeared (with redacted `null` location/contact/image/stock fields) in unfiltered, `q`, and `type` searches while being excluded by `district`/`city`/`pincode` filters.
- **After (`Phase 2F.1.1.2`):** `GET /api/v1/public/pharmacies` consistently returns **only** `approved_active` pharmacies across unfiltered, `q`, `type`, `district`, `city`, and `pincode` queries. `suspended`, `permanently_closed`, `pending_review`, `draft`, and `temporarily_unpublished` rows are excluded from directory results, while `/api/v1/public/pharmacies/[slug]` (Phase 2F.1.2) remains responsible for neutral QR/slug status notices. No `service_role` access or extra private fields were added.

---

## 4. Verification Commands & Results (0 Failed, 0 Skipped)

| Check | Command | Result |
| --- | --- | --- |
| **Unit & Guard Tests (`24/24`)** | `node --import ./scripts/register-test-hooks.mjs --test scripts/test-public-directory-unit.mjs scripts/test-auth-unit.mjs scripts/test-document-unit.mjs scripts/test-guards.mjs scripts/test-onboarding-unit.mjs` | **PASS** (`24/24` — `6` directory unit tests + `18` existing) |
| **Directory HTTP Integration (`1/1`)** | `node --test scripts/test-public-directory-integration.mjs` *(against `next start -p 3097` + local Supabase `127.0.0.1:55321`)* | **PASS** (`1/1`) |
| **Document Delivery & Revocation Integration (`1/1`)** | `node --test scripts/test-document-integration.mjs` *(against `next start -p 3097` + local Supabase `127.0.0.1:55321`)* | **PASS** (`1/1`) |
| **Prettier Format Check** | `npm run format:check` | **PASS** (`0`) |
| **ESLint** | `npm run lint` | **PASS** (`0`) |
| **TypeScript Typecheck** | `npm run typecheck` | **PASS** (`0`) |
| **Migration Validator** | `node scripts/validate-migrations.mjs` | **PASS** (`14` migrations, `20/20` RLS-enabled tables) |
| **Production Build** | `npx next build --webpack` | **PASS** (`0`) |

---

## 5. Limitations, Deferred Items & Non-Mutation Confirmation

- **Deferred / Production Limitations:** `DIR-AUD-03` (`lower(...)` functional index for `district`/`city` `ILIKE`) is deferred with no schema change. Live Upstash Redis distributed rate limiting, Vercel Edge header behavior, and production Supabase runtime remain unverified locally.
- **Non-Mutation Confirmation:** Zero SQL migrations or database schema changes were made; zero production Supabase changes occurred; zero commits, pushes, or deployments were performed; and **Phase 2F.1.2 has not started**.
