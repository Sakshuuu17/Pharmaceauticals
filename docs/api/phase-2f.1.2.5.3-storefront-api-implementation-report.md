# Phase 2F.1.2.5.3 — Single-Pharmacy Storefront Service & API Implementation Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.5.3 — `GET /api/v1/public/storefront`  
**Overall Verdict:** **`PASS`**  
**Date:** December 24, 2026  

---

## 1. Files Created & Modified

- **Created:**
  - `src/services/public/storefront.service.ts` — Single-pharmacy storefront service using `getClientPharmacySlug()` and `createSupabaseAdminClient().rpc('get_configured_storefront')`.
  - `src/app/api/v1/public/storefront/route.ts` — `GET /api/v1/public/storefront` (`dynamic = 'force-dynamic'`, `revalidate = 0`).
  - `scripts/test-public-storefront-unit.mjs` — Focused unit & route-handler tests.
  - `scripts/test-public-storefront-integration.mjs` — Live HTTP + local Supabase/Storage integration test.
  - `docs/api/phase-2f.1.2.5.3-storefront-api-implementation-report.md` *(this report)*.
- **Modified:**
  - `src/lib/security/rate-limit.ts` — Added `public_storefront: { limit: 120, windowSeconds: 60 }` (all 13 existing rules preserved).
  - `docs/api/api-endpoint-inventory.md` — Documented `GET /api/v1/public/storefront`.

---

## 2. Service, Route Behavior & Response Contract

- **Resolution & Fail-Closed Guards:**
  1. `GET /api/v1/public/storefront` generates a per-request `X-Request-Id` (`crypto.randomUUID()`), enforces IP rate limit (`public_storefront`, `120 req / 60s`), and rejects any query parameter (`searchParams.size > 0` -> `400 UNSUPPORTED_FILTER`).
  2. `getConfiguredStorefront()` validates `CLIENT_PHARMACY_SLUG` via `getClientPharmacySlug()` (`503 STOREFRONT_NOT_CONFIGURED` if missing/malformed), calls `public.get_configured_storefront()`, returns `404 STOREFRONT_NOT_FOUND` on `0` rows, `503 STOREFRONT_CONFIGURATION_CONFLICT` on `> 1` rows, and `503 STOREFRONT_CONFIGURATION_MISMATCH` if `row.slug !== configuredSlug`.
- **Response Contract (`PublicStorefrontResponse`):**
  - `slug`, `displayName`, `pharmacyType`, `status` (`approved_active` | `suspended` | `permanently_closed`), `addressLine`, `district`, `city`, `pincode`, `publicPhone`, `publicEmail`, `operatingHours`, `description`, `storefrontImageUrl` (`/api/v1/public/documents/[id]`), `lastStockPublishedAt`, `licences[]`, `pharmacists[]` (text credentials only, zero photo URLs), `stockEnabled: false`, `stock: []`, `stockDisclaimer: null`.
  - Redacts all location/contact/hours/image/licences/pharmacists fields to `null`/`[]` on `suspended`/`permanently_closed`; returns `404` on `draft`/`pending_review`/`temporarily_unpublished`.
  - **Headers (All Responses):** `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`, `X-Request-Id`.

---

## 3. Verification Results (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| `node --import ./scripts/register-test-hooks.mjs --test scripts/test-public-storefront-unit.mjs scripts/test-storefront-config-unit.mjs scripts/test-public-directory-unit.mjs scripts/test-auth-unit.mjs scripts/test-document-unit.mjs scripts/test-guards.mjs scripts/test-onboarding-unit.mjs` | **PASS** (`30/30` — `4` new storefront unit tests + `26` existing) |
| `node --test scripts/test-public-storefront-integration.mjs` *(against `next start -p 3098` + `127.0.0.1:55321`)* | **PASS** (`1/1`) |
| `npm run format:check`, `npm run lint`, `npm run typecheck` | **PASS** (`0`) |
| `node scripts/validate-migrations.mjs` | **PASS** (`15` migrations, `20/20` RLS tables) |
| `npx next build --webpack` | **PASS** (`0`) |

---

## 4. Remaining Risks & Non-Mutation Confirmation

- **Remaining Risks:** Directory retirement (`410 ENDPOINT_RETIRED` on `/api/v1/public/pharmacies`), `test-profile-and-concurrency.mjs:381` update, and local `Aarogya Pharmacy` demo seed remain deferred to subsequent approved subphases. Live Upstash Redis and Vercel Edge remain unverified locally.
- **Non-Mutation Confirmation:** Zero edits to Migration `000015`, RLS policies, DB privileges, frontend files, or demo seeds; zero commits, pushes, deployments, or production Supabase operations.
