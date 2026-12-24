# Phase 2F.1.1.1 — Independent Security Audit of Public Pharmacy Directory API

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e` *(Phase 2F.0–2F.1.1 changes are local and uncommitted)*  
**Target Endpoint:** `GET /api/v1/public/pharmacies`  
**Audit Mode:** Strictly Read-Only Independent Audit *(zero source, SQL, migration, test, or config edits)*  
**Date:** December 24, 2026  

---

## 1. Executive Verdict

**Verdict:** **`CONDITIONAL PASS`**

`GET /api/v1/public/pharmacies` enforces strong input validation, wildcard escaping, bounded pagination, deterministic tie-breaker sorting, strict output field minimization, `no-store` caching headers, and fail-closed IP rate limiting without introducing regressions into `src/lib/security/rate-limit.ts` or using `service_role`. Zero `CRITICAL` or `HIGH` vulnerabilities were found. One `MEDIUM` policy-consistency finding (`DIR-AUD-01`), one `LOW` test-coverage gap (`DIR-AUD-02`), and one `INFO` indexing observation (`DIR-AUD-03`) are documented below. **Safe to proceed to Phase 2F.1.2.**

---

## 2. Audit Scope & Files Inspected

- **Route & Service:** `src/app/api/v1/public/pharmacies/route.ts`, `src/services/public/directory.service.ts`, `src/lib/validation/public.ts`, `src/lib/http/errors.ts`, `src/lib/supabase/server.ts`.
- **Rate Limiting & IP:** `src/lib/security/rate-limit.ts` (including `git diff`), `src/lib/security/client-ip.ts`.
- **Controlled Document Delivery:** `src/app/api/v1/public/documents/[id]/route.ts`, `src/services/pharmacy/document.service.ts` (`loadControlledPublicDocument`).
- **Database Migrations & Views:** `supabase/migrations/20261224000003_pharmacies_and_memberships.sql`, `20261224000010_public_views_and_storage_buckets.sql`, `20261224000014_private_revocable_public_media.sql`.
- **Tests & Documentation:** `scripts/test-public-directory-unit.mjs`, `scripts/test-public-directory-integration.mjs`, `docs/api/phase-2f.1.0-public-api-implementation-plan.md`, `docs/api/phase-2f.1.1-public-directory-implementation-report.md`, `docs/api/api-endpoint-inventory.md`, `docs/architecture/security-architecture.md`, `docs/architecture/workflow-architecture.md`.

---

## 3. Git Baseline & Working-Tree Preservation

- **Verified:** `git rev-parse HEAD` = `c04a93591055914f9e6f73ef21227b86acd6d86e`, `git branch --show-current` = `main`.
- **Working Tree (`git status --short`):** `M src/lib/security/rate-limit.ts`, plus untracked files under `docs/api/`, `scripts/test-public-directory-*.mjs`, `src/app/api/v1/public/pharmacies/`, `src/lib/validation/public.ts`, and `src/services/public/`. All uncommitted work was preserved untouched.

---

## 4. Public Data Exposure Audit (Task A)

- **Verified:** `defaultFetchDirectoryRows` (`src/services/public/directory.service.ts:62-66`) queries `public.public_pharmacy_profiles` via `createSupabaseServerClient()` (anon key; zero `service_role`) with an explicit 11-column `.select(...)`: `slug, display_name, pharmacy_type, status, address_line, district, city, pincode, description, storefront_image_doc_id, last_stock_published_at`.
- **Verified:** `mapDirectoryRowToPublicCard` (`directory.service.ts:116-140`) projects only allowlisted `PublicPharmacyCard` fields (`slug`, `displayName`, `pharmacyType`, `status`, `addressLine`, `district`, `city`, `pincode`, `description`, `storefrontImageUrl`, `lastStockPublishedAt`).
- **Verified Excluded:** Internal `id`, `legal_name`, `public_phone`, `public_email`, `operating_hours`, `storefront_image_path`, `object_path`, owner/staff memberships, drug licences, pharmacist data, applications, and audit logs.
- **Verified View Definition (`20261224000014`):** `storefront_image_path` is `NULL::text`; `storefront_image_doc_id` is projected only when `p.status = 'approved_active'` and the linked `documents` row is in `public_media`, `storefront_image_approved`, `approved`, `clean`, not deleted, and not expired.

---

## 5. Publication & Status Policy Audit (Task B)

- **Verified Excluded:** `draft`, `pending_review`, `needs_correction`, `re_verification_required`, `temporarily_unpublished`, and `rejected` rows are excluded at the SQL view level (`20261224000014:46-50`).
- **Verified Redaction:** `mapDirectoryRowToPublicCard` (`directory.service.ts:124-139`) sets `addressLine`, `district`, `city`, `pincode`, `description`, `storefrontImageUrl`, and `lastStockPublishedAt` to `null` for `suspended` and `permanently_closed` rows. Malformed rows missing `slug`, `display_name`, `pharmacy_type`, or `status` return `null` and are filtered out.
- **Finding (`DIR-AUD-01`, MEDIUM):** `security-architecture.md:71` and `workflow-architecture.md:47` state that suspension removes a pharmacy from active search/directory while retaining a neutral inactive notice on the QR/slug page, whereas `GET /api/v1/public/pharmacies` currently returns `suspended` and `permanently_closed` rows (redacted) in unfiltered, `q`, and `type` searches (while `district`/`city`/`pincode` filters exclude them because those columns are `NULL` in `public_pharmacy_profiles`).

---

## 6. Query & Database Security Audit (Task C)

- **Verified Input Validation (`src/lib/validation/public.ts`):**
  - `q`: trimmed, `2..80` chars; `district`/`city`: trimmed, `2..60` chars; `pincode`: `/^[1-9][0-9]{5}$/`; `type`: `retail | hospital`; `sort`: `name_asc | recent_stock`.
  - Rejects unsupported keys (`400 UNSUPPORTED_FILTER`), duplicate keys (`400 DUPLICATE_QUERY_PARAM`), empty/whitespace-only `q=` (`400 VALIDATION_ERROR`), and out-of-range pagination (`page` `1..200`, `pageSize` `1..50`).
- **Verified Escaping & Stability:**
  - `escapeIlikePattern` escapes `\`, `%`, and `_` before `.ilike(...)` calls.
  - Both `name_asc` and `recent_stock` append `.order('slug', { ascending: true })` (`slug` is `UNIQUE`), guaranteeing deterministic pagination ordering.
- **Observation (`DIR-AUD-03`, INFO):** `district` and `city` use `.ilike(...)` against B-tree `(status, district, city)`.

---

## 7. Rate-Limiter & Shared Regression Audit (Tasks D & H)

- **Verified Diff (`git diff src/lib/security/rate-limit.ts`):** Only `'public_directory'` (`{ limit: 60, windowSeconds: 60 }`) was added to `AuthRateLimitAction` and `AUTH_RATE_LIMIT_RULES`. All 12 existing rate-limit rules (`register`, `login`, `forgot_password`, `reset_password`, `onboarding_draft`, `onboarding_submit`, `admin_decision`, `profile_update`, `document_upload`, `document_signed_url`, `document_review`, `public_document_delivery`) are 100% unchanged.
- **Verified Enforcement Order:** `route.ts:20-21` runs `getTrustedClientIp(request.headers)` and `enforceAuthRateLimit('public_directory', ipAddress)` before query parsing and before any Supabase query.
- **Verified IP & Fail-Closed Behavior:** `client-ip.ts` trusts `x-vercel-forwarded-for` / `x-real-ip` on Vercel (`VERCEL === '1'`), ignoring client `x-forwarded-for`. `enforceAuthRateLimit` fails closed (`503 RATE_LIMITER_UNAVAILABLE`) when `VERCEL_ENV === 'production'` or non-localhost `NODE_ENV === 'production'` without Upstash Redis, and validates every Upstash pipeline item (`INCR`, `EXPIRE`, `TTL`).

---

## 8. Cache & Document URL Audit (Task E)

- **Verified Headers (`route.ts:8-16, 28-37`):** `dynamic = 'force-dynamic'`, `revalidate = 0`, and `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff` are set on both `200` and error responses.
- **Verified Document Delivery (`documents/[id]/route.ts`, `document.service.ts:665-724`):** `storefrontImageUrl` points to `/api/v1/public/documents/[id]`, which re-verifies `public_media`, `storefront_image_approved`, `approved`, `clean`, `is_deleted = false`, `storage_deleted_at IS NULL`, `expires_on`, and `pharmacies.status = 'approved_active'` per request via `createSupabaseAdminClient()` and streams from private Storage (`404` if revoked/expired/infected/suspended).

---

## 9. Failure & Error Handling Audit (Task F)

- **Verified:** Database errors in `defaultFetchDirectoryRows` throw `ApiError(500, 'DIRECTORY_QUERY_FAILED', 'Unable to load pharmacy directory.')` (`directory.service.ts:99-105`), preventing raw PostgREST/SQL error or stack-trace leakage. Unexpected exceptions map to `500 INTERNAL_ERROR` via `handleApiError`. Zero `service_role` fallback exists.

---

## 10. Test Quality & Verification Evidence (Task G)

- **Verified Locally in This Audit (0 Failed, 0 Skipped):**
  - `npm run format:check`, `npm run lint`, `npm run typecheck`, `node scripts/validate-migrations.mjs`: **PASS** (`14` migrations, `20/20` RLS tables).
  - `node --import ./scripts/register-test-hooks.mjs --test scripts/test-public-directory-unit.mjs scripts/test-auth-unit.mjs scripts/test-document-unit.mjs scripts/test-guards.mjs scripts/test-onboarding-unit.mjs`: **`23/23` PASS** (`5` new directory unit tests + `18` existing).
- **Reported by Phase 2F.1.1 (Not Re-Executed in Read-Only Audit):** `scripts/test-public-directory-integration.mjs` (`1/1` PASS against `next start -p 3097` + local Supabase `127.0.0.1:55321`) and `npx next build --webpack`.
- **Production Limitations (Unverified Locally):** Live Upstash Redis distributed concurrency, Vercel Edge `x-vercel-forwarded-for` injection, and production Supabase runtime.
- **Test Gaps (`DIR-AUD-02`, LOW):** `test-public-directory-integration.mjs` does not test `permanently_closed`/`pending_review`, promoted `storefrontImageUrl` + revocation end-to-end in the directory response, tie-breaker ordering, or HTTP `500`/`503` response headers.

---

## 11. Findings Summary & Required Corrections

| ID | Severity | Location | Summary & Recommended Correction | Blocks 2F.1.2? |
| --- | --- | --- | --- | :---: |
| **`DIR-AUD-01`** | **MEDIUM** | `src/services/public/directory.service.ts:62-66`, `20261224000014:46-50` | `suspended`/`permanently_closed` rows appear (redacted) in unfiltered/`q`/`type` directory searches, conflicting with `security-architecture.md:71` & `workflow-architecture.md:47`. **Correction:** Confirm policy; either filter `.eq('status', 'approved_active')` in `defaultFetchDirectoryRows` or update architecture docs. | **No** |
| **`DIR-AUD-02`** | **LOW** | `scripts/test-public-directory-integration.mjs:27-182` | Missing HTTP integration cases for `permanently_closed`/`pending_review`, promoted `storefrontImageUrl`, tie-breaker sorting, and `500`/`503` headers. **Correction:** Expand integration tests. | **No** |
| **`DIR-AUD-03`** | **INFO** | `src/services/public/directory.service.ts:71-75` | `ILIKE` on `district`/`city` cannot use B-tree equality columns in `idx_pharmacies_status_location`. **Correction:** Add `lower(...)` functional indexes later if needed. | **No** |

---

## 12. Phase 2F.1.2 Readiness Decision

**Ready to proceed to Phase 2F.1.2 (`GET /api/v1/public/pharmacies/[slug]`)** upon explicit user approval. `DIR-AUD-01` does not leak private data and does not block Phase 2F.1.2, but should be confirmed before public frontend launch.
