# Phase 2F.1.1 — Public Pharmacy Directory API Implementation Report

> **Historical Notice (Superseded):** `GET /api/v1/public/pharmacies` was subsequently retired to `410 ENDPOINT_RETIRED` in **Phase 2F.1.2.5.4** in favor of the single-pharmacy storefront (`GET /api/v1/public/storefront`). Preserved for historical audit traceability.

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `c04a935`)  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Phase:** 2F.1.1 — `GET /api/v1/public/pharmacies`  
**Date:** December 24, 2026  
**Overall Verdict:** **`PASS`** (Local Implementation & Verification)

---

## 1. Implementation Summary
Implemented `GET /api/v1/public/pharmacies` using the existing `public_pharmacy_profiles` curated view via `createSupabaseServerClient()` (anon key, zero `service_role` usage). Enforces IP-scoped rate limiting (`60 req / 60s`) before parameter parsing, strict Zod + duplicate/unsupported query-key validation, wildcard-escaped filtering, allowlisted sorting, strict response field minimization, and `Cache-Control: no-store, private, no-cache, max-age=0`.

---

## 2. Files Created & Modified
- **Created:**
  - `src/lib/validation/public.ts`
  - `src/services/public/directory.service.ts`
  - `src/app/api/v1/public/pharmacies/route.ts`
  - `scripts/test-public-directory-unit.mjs`
  - `scripts/test-public-directory-integration.mjs`
  - `docs/api/phase-2f.1.1-public-directory-implementation-report.md`
- **Modified:**
  - `src/lib/security/rate-limit.ts` (added `public_directory: { limit: 60, windowSeconds: 60 }`)
  - `docs/api/api-endpoint-inventory.md`
  - `docs/api/frontend-backend-integration-contract.md`
  - `docs/api/api-testing-matrix.md`

---

## 3. Database Dependencies & Public Field Allowlist
- **View Used:** `public.public_pharmacy_profiles` (`GRANT SELECT` to `anon, authenticated`; indexes `idx_pharmacies_status_location`, `idx_pharmacies_pincode`, `idx_pharmacies_display_name_trgm`).
- **Allowlisted Card Fields (`PublicPharmacyCard`):** `slug`, `displayName`, `pharmacyType` (`retail` | `hospital`), `status` (`approved_active` | `suspended` | `permanently_closed`), `addressLine`, `district`, `city`, `pincode`, `description`, `storefrontImageUrl` (`/api/v1/public/documents/[id]` when active), `lastStockPublishedAt`.
- **Excluded Fields:** Internal `id`, `legal_name`, `public_phone`, `public_email`, `operating_hours`, `storefront_image_path`, `storefront_image_doc_id`, `object_path`, owner/staff data, licences, pharmacist photos, and audit records.

---

## 4. Security Decisions
- Rate limit (`enforceAuthRateLimit('public_directory', ipAddress)`) runs before query parsing; production fails closed (`503 RATE_LIMITER_UNAVAILABLE`) when Upstash is unconfigured.
- Rejects duplicate query keys (`400 DUPLICATE_QUERY_PARAM`) and unsupported query keys (`400 UNSUPPORTED_FILTER`).
- Escapes `%`, `_`, and `\` in `q`, `district`, `city` (`escapeIlikePattern`).
- Redacts `addressLine`, `district`, `city`, `pincode`, `description`, `storefrontImageUrl`, `lastStockPublishedAt` to `null` on `suspended` / `permanently_closed` rows; `draft` / `pending_review` / `temporarily_unpublished` are excluded by `public_pharmacy_profiles`.

---

## 5. Tests & Quality Checks Executed (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| `npm run format:check`, `npm run lint`, `npm run typecheck` | **PASS** (`0`) |
| `node --import ./scripts/register-test-hooks.mjs --test scripts/test-public-directory-unit.mjs scripts/test-auth-unit.mjs scripts/test-document-unit.mjs scripts/test-guards.mjs scripts/test-onboarding-unit.mjs` | **PASS** (`23/23` — `5` new directory unit tests + `18` existing) |
| `node --test scripts/test-public-directory-integration.mjs` (against `next start -p 3097` + `127.0.0.1:55321`) | **PASS** (`1/1` — active/suspended/draft/unpub filtering, minimization, wildcard escaping, `400` validation, `429` rate limit) |
| `npx next build --webpack` | **PASS** (`0`) |

---

## 6. Known Limitations, Deferred Findings & Git Status
- **Deferred:** `FND-2F0-01` (pharmacist photos), `FND-2F0-02` (`requestId` correlation), live Upstash Redis distributed verification, and Vercel Edge CDN verification.
- **Git Status:** Branch `main`, `HEAD` at `c04a935`; all Phase 2F.0–2F.1.1 changes remain local and uncommitted (**no migrations, no production changes, no commits, no pushes, no deployments**).
