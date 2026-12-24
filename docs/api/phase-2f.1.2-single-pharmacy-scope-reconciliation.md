# Phase 2F.1.2 — Single-Pharmacy Scope Reconciliation & Storefront Configuration

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2 — Architecture & Security Reconciliation *(No schema or API changes implemented yet)*  
**Date:** December 24, 2026  

---

## 1. Final Proposed Architecture

PharmaSite retains its **multi-tenant PostgreSQL schema and RLS foundation internally** (all 20 RLS-enabled tables, `pharmacy_memberships`, `documents`, `audit_logs`, and admin/pharmacy dashboards remain intact), while **exposing a strictly single-pharmacy public surface**:

- **Public Storefront Endpoint:** `GET /api/v1/public/storefront` (singleton route; zero user-controlled tenant or slug parameters).
- **Public Document Delivery:** `GET`/`HEAD /api/v1/public/documents/[id]` continues to serve only the configured pharmacy's approved, clean, non-expired `public_media` storefront image via `loadControlledPublicDocument`, checking authoritative DB state per request.
- **Public Stock & Pharmacist Photos:** Public stock is **disabled by default** (`stockEnabled: false`, `stock: []`); pharmacist photos remain **deferred** (`FND-2F0-01` + DPDP legal sign-off).

---

## 2. Server-Side Pharmacy Identity Resolution

- **Server-Only Configuration:** Define `CLIENT_PHARMACY_SLUG` in `src/lib/env.server.ts` (never `NEXT_PUBLIC_*`, never sent to browser bundles or client components).
- **Resolution Flow:**
  1. `getClientPharmacySlug()` validates `CLIENT_PHARMACY_SLUG` against `slugSchema`. If missing or malformed, fail closed with `503 STOREFRONT_NOT_CONFIGURED` (never falls back to another pharmacy or arbitrary first row).
  2. Server-side `storefront.service.ts` resolves **only** the pharmacy matching that configured `slug`.
  3. Any unexpected query parameters on `GET /api/v1/public/storefront` are rejected with `400 UNSUPPORTED_FILTER`. User-supplied `?slug=` or `?pharmacyId=` parameters are never accepted.
- **Authorized Fictional Demo Identity (Temporary Dev/Staging Only):**
  - `displayName`: `Aarogya Pharmacy`
  - `slug`: `aarogya-pharmacy-demo`
  - `addressLine`: `Shop 12, Demo Market, Gomti Nagar` (`Lucknow`, `Uttar Pradesh`, `226010`)
  - `publicPhone`: `0000000000` *(explicit invalid placeholder)*
  - `publicEmail`: `demo@example.invalid`
  - `operatingHours`: `9 AM–9 PM`

---

## 3. Public SQL View Exposure Analysis & Secure Replacement Access Path

### Current Risk
Migration `20261224000010_public_views_and_storage_buckets.sql` grants `SELECT` to `anon, authenticated` on all five public views:
- `public_pharmacy_profiles`
- `public_pharmacy_slug_redirects`
- `public_pharmacy_licences`
- `public_pharmacy_pharmacists`
- `public_published_stock`

Because `NEXT_PUBLIC_SUPABASE_ANON_KEY` is public in the browser, an attacker can query PostgREST directly (`/rest/v1/public_pharmacy_profiles`) and enumerate **every** `approved_active` (and `suspended`/`permanently_closed`) pharmacy, licence, pharmacist, and stock item across tenants.

### Why Grants Must Not Be Revoked Blindly
`src/services/public/directory.service.ts` (and any server component using `createSupabaseServerClient()`) queries `public_pharmacy_profiles` with the `anon` key. Simply running `REVOKE SELECT ... FROM anon` without a replacement access path would immediately break `directory.service.ts` and `test-public-directory-integration.mjs`.

### Proposed Secure Replacement Access Path
1. **Option A (Recommended — Server-Only Admin Read with Strict Allowlist Projection):**
   - Implement `storefront.service.ts` using `createSupabaseAdminClient()` (`server-only`) **strictly** scoped to `.eq('slug', getClientPharmacySlug())` and explicit column allowlists (never returning `id`, `legal_name`, `object_path`, `issued_on`, `retention_due_on`, or `published_by`), **or** a parameterless `SECURITY DEFINER` RPC reading a non-public `platform_settings` (`client_pharmacy_slug`) key.
2. **Option B (Migration Step — After Directory Retirement & Service Switchover):**
   - Once `storefront.service.ts` is live and `GET /api/v1/public/pharmacies` is retired, execute a dedicated migration to `REVOKE SELECT ON public_pharmacy_profiles, public_pharmacy_slug_redirects, public_pharmacy_licences, public_pharmacy_pharmacists, public_published_stock FROM anon, authenticated;` so direct PostgREST enumeration returns `401/403`.

---

## 4. Directory API Retirement Strategy (`GET /api/v1/public/pharmacies`)

To preserve audit traceability without silently deleting Phase 2F.1.1 work:
1. **Retire Endpoint Behavior (Approved Follow-Up):** Update `GET /api/v1/public/pharmacies` to return `410 Gone` (`{ error: { code: 'ENDPOINT_RETIRED', message: 'Public pharmacy directory is not enabled for this single-pharmacy storefront.' } }`) with `no-store` headers, rather than exposing multi-pharmacy search.
2. **Update Inventory & Contracts:** Mark `GET /api/v1/public/pharmacies` as `Retired (410 Gone)` in `docs/api/api-endpoint-inventory.md` and `docs/api/frontend-backend-integration-contract.md`.
3. **Preserve Historical Tests / Docs:** Keep Phase 2F.1.1–2F.1.1.3 reports intact as historical records and update `test-public-directory-integration.mjs` to assert `410 ENDPOINT_RETIRED` once retired.

---

## 5. Demo Data Strategy

- Create a dedicated, clearly labelled local demo seed (e.g., `supabase/demo-seed.sql` or guarded local script, never auto-run in production) inserting **only** `Aarogya Pharmacy` (`aarogya-pharmacy-demo`, `status = 'approved_active'`).
- **Zero Fabricated Credentials:** Do **not** insert fake `pharmacy_licences` or fake `pharmacy_pharmacist_assignments` / UPPC registration numbers. `licences` and `pharmacists` arrays return `[]` until real verified records exist.
- **Public Stock:** Disabled by default (`public_stock_enabled = false` / `stockEnabled: false`, `stock: []`).

---

## 6. Security Threat Analysis

| Threat | Mitigation |
| :--- | :--- |
| **Tenant Enumeration via `[slug]` / Query Params** | Singleton `GET /api/v1/public/storefront` rejects query params (`400`); server resolves solely from `CLIENT_PHARMACY_SLUG`. |
| **Direct PostgREST `anon` Enumeration** | Migration revokes `anon`/`authenticated` `SELECT` on all 5 `public_*` views after `storefront.service.ts` replacement path is deployed. |
| **Browser Exposure of Client Config** | `CLIENT_PHARMACY_SLUG` lives in `env.server.ts` (`server-only`); never prefixed `NEXT_PUBLIC_`. |
| **Suspended / Closed / Unpublished Leakage** | `approved_active` returns allowlisted storefront; `suspended` / `permanently_closed` return neutral redacted status notice; `draft` / `pending_review` / `temporarily_unpublished` return `404`. |
| **Revoked Storefront Image Access** | `storefrontImageUrl` points to `/api/v1/public/documents/[id]`; `loadControlledPublicDocument` checks private `public_media` + DB state per request and returns `404` on revocation. |
| **Rate-Limit Bypass / DoS** | `enforceAuthRateLimit('public_storefront', ipAddress)` (`120 req / 60s`) runs before DB queries; fails closed (`503`) in production without Upstash Redis. |

---

## 7. Required Migrations & API Changes (Pending Approval)

1. **Config:** Add `CLIENT_PHARMACY_SLUG` (optional in `env.server.ts` for non-storefront scripts, required by `getClientPharmacySlug()`) + `.env.example` placeholder.
2. **Rate Limit:** Add `public_storefront: { limit: 120, windowSeconds: 60 }` to `src/lib/security/rate-limit.ts`.
3. **New Endpoint:** `src/services/public/storefront.service.ts` + `src/app/api/v1/public/storefront/route.ts`.
4. **Directory Retirement:** Return `410 ENDPOINT_RETIRED` on `GET /api/v1/public/pharmacies` (and update inventory/tests).
5. **Database Migration (`000015`):** Revoke `anon`/`authenticated` `SELECT` on the 5 `public_*` views (after switching tests/services off direct `anon` view reads).
6. **Demo Seed:** Local-only demo seed for `Aarogya Pharmacy` (`aarogya-pharmacy-demo`) with zero fabricated licences/pharmacists.

---

## 8. Test Plan & Acceptance Criteria

- **Unit Tests:** `getClientPharmacySlug()` validation & fail-closed `503`; `GET /api/v1/public/storefront` rejects query params (`400`); allowlist mapper excludes `id`, `legal_name`, `object_path`, `issued_on`, `retention_due_on`; `suspended`/`permanently_closed` redaction; `stockEnabled: false` default; `503`/`500` error shapes & `no-store` headers.
- **Local Supabase Integration Tests:**
  - Resolves `aarogya-pharmacy-demo` (`200`), returns `licences: []`, `pharmacists: []`, `stockEnabled: false`, `stock: []`.
  - Ignores/rejects attempts to pass `?slug=other` (`400`).
  - `draft` / `pending_review` / `temporarily_unpublished` -> `404`; `suspended` / `permanently_closed` -> `200` neutral redacted notice.
  - Promoted `public_media` storefront image returns `200` via `/api/v1/public/documents/[id]` and `404` after revocation.
  - Direct `anon` PostgREST query to `public_pharmacy_profiles` fails (`401/403`) after Migration `000015`.
  - `GET /api/v1/public/pharmacies` returns `410 ENDPOINT_RETIRED`.

---

## 9. Remaining Blockers

- **Approval Required Before Implementation:** Explicit authorization to (1) add `CLIENT_PHARMACY_SLUG` to `env.server.ts`, (2) implement `GET /api/v1/public/storefront`, (3) retire `GET /api/v1/public/pharmacies` (`410`), (4) author Migration `000015` revoking `anon`/`authenticated` `SELECT` on the 5 `public_*` views, and (5) create the local `Aarogya Pharmacy` demo seed.
