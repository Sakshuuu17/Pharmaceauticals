# Phase 2F.1.2 — Single-Pharmacy Public Storefront API Readiness & Blocker Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2 — Single-Pharmacy Public Storefront API  
**Status:** **`BLOCKED — STOPPED BEFORE IMPLEMENTATION`** *(Pending architectural & configuration decisions)*  
**Date:** December 24, 2026  

---

## 1. Executive Summary & Stop Reason

Per Phase 2F.1.2 instructions, implementation is **stopped prior to writing code** because:
1. **No configured client pharmacy identity or slug exists** in `src/lib/env.ts`, `src/lib/env.server.ts`, `.env.example`, `public.platform_settings` (`stale_stock_days`, `enable_hospital_ptr_ptc`, `maintenance_banner`), or `docs/discovery/client-profile.md` (which uses a fictional placeholder association, *UPICPA*). Inventing a client identity or slug is prohibited.
2. **Structural multi-tenant vs. single-client architecture mismatch:** The existing database (`pharmacies`, `public_pharmacy_profiles`, `public_pharmacy_slug_redirects`, `public_pharmacy_licences`, `public_pharmacy_pharmacists`, `public_published_stock`) and Phase 2F.1.1 (`GET /api/v1/public/pharmacies`) were designed for a **multi-pharmacy platform**, including `GRANT SELECT ... TO anon` on all five `public_*` views. Supporting a single-client public website safely requires explicit decisions on client resolution, directory retirement/gating, and PostgREST view isolation.

---

## 2. Scope Reconciliation with Multi-Pharmacy Directory Work

- **What Exists (`Phase 2F.1.1` – `2F.1.1.3`):** `GET /api/v1/public/pharmacies` queries `public_pharmacy_profiles` with search (`q`), location (`district`, `city`, `pincode`), `type`, sorting, and pagination across all `approved_active` pharmacies. It is local/uncommitted and verified (`PASS` in Phase 2F.1.1.3).
- **Conflict with Single-Client Scope:** A single-client pharmacy website must not expose a multi-pharmacy discovery directory, cross-pharmacy search, or other tenants' listings.
- **Preservation:** Per instructions, `GET /api/v1/public/pharmacies` and its tests have **not** been deleted, disabled, rewritten, or repurposed pending explicit approval on how to retire or gate them (e.g., remove route or restrict to single-client config).

---

## 3. Endpoint Contract & Slug Appropriateness Analysis

- **Is `/api/v1/public/pharmacies/[slug]` appropriate for a single-client website?**
  - **Recommended Contract:** `GET /api/v1/public/storefront` (singleton route with no user-supplied tenant parameter).
  - **If `/api/v1/public/pharmacies/[slug]` is kept for QR/URL compatibility:** It must validate `slug` with `slugSchema`, compare it strictly against the server-configured client pharmacy slug (or an explicit `public_pharmacy_slug_redirects` entry belonging **only** to that configured pharmacy), and return a generic `404 NOT_FOUND` for any other slug—never querying or revealing whether another tenant exists.
- **Required Behavior (Once Configured):**
  - `approved_active`: `200` with allowlisted storefront profile, opening hours, verified licence summary, authorized pharmacist text credentials (no photos until `FND-2F0-01` + DPDP sign-off), controlled `/api/v1/public/documents/[id]` storefront image URL, and published stock summary with `publishedAt`, `isStale`, `staleThresholdDays`, and explicit *"Published snapshot — not live inventory"* disclaimer.
  - `suspended` / `permanently_closed`: `200` neutral privacy-safe status notice (`status`, `displayName`, redacted contact/location/stock/media).
  - `draft` / `pending_review` / `needs_correction` / `temporarily_unpublished` / `rejected` / invalid or non-client slug: `404 NOT_FOUND`.
  - **Headers:** `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`.

---

## 4. Pharmacy Identity, Resolution & Security / Tenant-Isolation Analysis

- **Server-Side Resolution Strategy:** Resolve the single client pharmacy from an explicit server-side configuration (e.g., `CLIENT_PHARMACY_SLUG` or `CLIENT_PHARMACY_ID` in `env.server.ts` / `platform_settings`)—never from request headers, query params, or arbitrary `[slug]` lookups.
- **Critical Architectural Risk (`anon` PostgREST Views):** Currently, `20261224000010_public_views_and_storage_buckets.sql` grants `SELECT` to `anon, authenticated` on `public_pharmacy_profiles`, `public_pharmacy_slug_redirects`, `public_pharmacy_licences`, `public_pharmacy_pharmacists`, and `public_published_stock` for **all** `approved_active` rows. Because `NEXT_PUBLIC_SUPABASE_ANON_KEY` is public in the browser, anyone calling Supabase PostgREST directly could enumerate other pharmacies if any exist in the DB. Full single-client isolation requires scoping the views or revoking `anon` direct view access (and/or enforcing a single-pharmacy DB constraint) in an approved migration.
- **Document Eligibility:** Storefront images continue to flow exclusively through `GET /api/v1/public/documents/[id]` (`loadControlledPublicDocument`), checking private `public_media` Storage and authoritative DB state per request.

---

## 5. Public / Private Field Allowlist

- **Publicly Allowed (Active Client Pharmacy):** `slug`, `displayName`, `pharmacyType`, `status`, `addressLine`, `district`, `city`, `pincode`, `publicPhone`, `publicEmail`, `operatingHours`, `description`, `storefrontImageUrl` (`/api/v1/public/documents/[id]`), `lastStockPublishedAt`, `isStale`, `staleThresholdDays`, `licences[]` (`formType`, `licenceNumber`, `licenceHolderName`, `verificationStatus`), `pharmacists[]` (`fullName`, `qualification`, `uppcRegistrationNo`, `assignmentRole`, `dutyTimings` — **no photo URL**), `stock[]` (only if public stock is approved).
- **Strictly Excluded:** Internal `id`, `pharmacy_id`, `legal_name`, `issued_on`, `retention_due_on`, `storefront_image_path`, `object_path`, `pharmacy_memberships`, `pharmacy_applications`, `stock_records` (drafts), `audit_logs`, `review_note`, `uploaded_by`, `published_by`, and any other pharmacy's records.

---

## 6. SEO & Discoverability Data Requirements *(Technical Readiness Only)*

To support SEO, Local SEO, SXO, AEO, GEO, AIO, E-E-A-T, and accessibility without claiming ranking guarantees:
- **Metadata & Canonical URLs:** `displayName`, `description`, `district`, `city`, canonical `slug` / site URL.
- **LocalBusiness / `Pharmacy` JSON-LD:** `displayName`, `addressLine`, `city`, `district`, `pincode`, `publicPhone`, `publicEmail`, structured `operatingHours`, `storefrontImageUrl`.
- **E-E-A-T & Freshness:** Verified licence summary (`formType`, `licenceNumber`, `verificationStatus`), registered pharmacist text credentials, `lastStockPublishedAt`, `isStale`, and non-live-inventory disclaimer.
- **Structured Content / FAQ / Sitemap / Robots:** Consistent `200`/`404` status semantics and `Cache-Control: no-store` on mutable status/stock responses.

---

## 7. Test Coverage, Files Changed & Git Status

- **Implementation & Tests:** None created or run for Phase 2F.1.2 because implementation stopped at the configuration/architecture blocker.
- **Files Created:** `docs/api/phase-2f.1.2-single-pharmacy-storefront-report.md` *(this report only)*.
- **Git Baseline & Working Tree:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`; `M src/lib/security/rate-limit.ts`, `?? docs/api/`, `?? scripts/test-public-directory-*.mjs`, `?? src/app/api/v1/public/pharmacies/`, `?? src/lib/validation/public.ts`, `?? src/services/public/`.
- **Non-Mutation Confirmation:** Zero source, SQL, migration, test, or config changes made for Phase 2F.1.2; no commits, pushes, or deployments; medicine search and complaint APIs not started.

---

## 8. Required Decisions & Blockers Before Implementation

1. **Client Pharmacy Identity:** Provide the exact `CLIENT_PHARMACY_SLUG` (or `CLIENT_PHARMACY_ID`) configuration mechanism (env var vs. `platform_settings`) and confirm whether a single-pharmacy DB constraint is desired.
2. **Endpoint Route:** Confirm `GET /api/v1/public/storefront` vs. `GET /api/v1/public/pharmacies/[slug]` (strictly matched to the configured client pharmacy).
3. **Existing Directory (`Phase 2F.1.1`) & `anon` Views:** Confirm whether `GET /api/v1/public/pharmacies` should be retired/disabled and whether `public_*` SQL views should be scoped/restricted to prevent direct `anon` PostgREST enumeration.
4. **Public Stock & Pharmacist Photos:** Confirm whether `public_published_stock` is enabled on the single-client storefront and keep pharmacist photos deferred (`FND-2F0-01` + DPDP).
