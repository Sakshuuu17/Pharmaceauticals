# PharmaSite — Frontend–Backend Integration Contract

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2F.0 — Backend API Readiness & Architecture Audit  
**Audience:** Independent Frontend Workstream (Mock-to-API Replacement Blueprint)

---

## 1. Authentication, Session & Role Context
- **Session Model:** Cookie-based Supabase SSR (`HttpOnly` cookies); frontend never reads or sends raw JWTs or `service_role` keys.
- **Role & Membership Context (`GET /api/v1/account/me`):** Returns `{ userId, email, emailVerified, fullName, globalRoles, memberships: [{ pharmacyId, displayName, slug, status, memberRole }] }`.
- **Unverified Users:** Receive `403 EMAIL_NOT_VERIFIED` on onboarding/pharmacy mutations; UI should prompt email verification.
- **Multi-Pharmacy Users:** Frontend must pass explicit `pharmacyId` in query/body when a user belongs to >1 pharmacy.

---

## 2. Public vs. Private Data & Document Delivery
- **Public Storefront (`GET /api/v1/public/storefront`):**
  - Singleton endpoint returning the single configured client pharmacy (`slug`, `displayName`, `pharmacyType`, `status`, `addressLine`, `district`, `city`, `pincode`, `publicPhone`, `publicEmail`, `operatingHours`, `description`, `storefrontImageUrl`, `lastStockPublishedAt`, `licences[]`, `pharmacists[]`, `stockEnabled: false`, `stock: []`, `stockDisclaimer: null`; `Cache-Control: no-store, private, no-cache, max-age=0`, `X-Request-Id`). Rejects query params (`400 UNSUPPORTED_FILTER`) and `POST` (`405 METHOD_NOT_ALLOWED`).
  - **Scope Guardrails:** Single configured pharmacy website only (no marketplace, no e-commerce, no checkout, no payments, no prescription processing; internal multi-tenant DB retained; local dev demo uses fictional `Aarogya Pharmacy` / `aarogya-pharmacy-demo`).
- **Public Directory (`GET /api/v1/public/pharmacies`) — RETIRED (`410 ENDPOINT_RETIRED`):**
  - Retired for single-pharmacy storefront scope; returns `410` with `{ error: { code: 'ENDPOINT_RETIRED', message } }`.
- **Public Profiles (`GET /api/v1/public/pharmacies/[slug]`) — SUPERSEDED:**
  - Superseded by singleton `GET /api/v1/public/storefront`; all 5 `public_*` views have `SELECT` revoked from `anon, authenticated` (Migration `000015`).
  - Derived strictly from `public_pharmacy_profiles`, `public_pharmacy_licences`, `public_pharmacy_pharmacists`, and `public_published_stock`.
  - **Omitted Publicly:** `legal_name`, `issued_on`, `retention_due_on`, private licence/ownership docs, `pharmacist_registry`, and internal Storage paths (`storefront_image_path` is `null`).
  - **Storefront Image URL:** Render `/api/v1/public/documents/${storefront_image_doc_id}` when `storefront_image_doc_id !== null`. Do **not** construct direct Supabase Storage URLs (`public_media` is private) and do **not** aggressively cache (`no-store`).
  - **Public Pharmacist Photos (`FND-2F0-01` — Deferred / Blocked):** Controlled delivery currently supports `storefront_image_approved` **only**. `public_pharmacy_pharmacists` (`20261224000010:74`) projects a stale `object_path`; **public pharmacist photo delivery is NOT implemented** and remains blocked pending `OQ-03` (signed UP FSDA circular), DPDP/privacy legal review, and a future controlled-delivery migration. Do not treat photo upload as permission to publish.
- **Private Documents:** Pharmacy/Admin UIs fetch a 300-second signed URL via `GET /api/v1/pharmacy/documents/[id]/signed-url` or `/api/v1/admin/documents/[id]/signed-url`.

---

## 3. Stock Freshness & Public Disclaimers
- Published stock is a **point-in-time snapshot**, **not** live POS inventory.
- Every stock response includes:
  - `publishedAt` (ISO-8601 UTC; frontend formats to IST `Asia/Kolkata`)
  - `isStale` (`boolean`, computed against `platform_settings.stale_stock_days`, default `7`)
  - `staleThresholdDays` (`number`)
- Suspended / permanently closed pharmacies display a neutral status banner with address/contact/stock hidden (`NULL`); `temporarily_unpublished` pharmacies are excluded (`404`).

---

## 4. Pagination, Loading, Empty & Error States
- **Pagination (`AUD-2F0-02`):** New Phase 2F list endpoints return `{ items, pagination: { page, pageSize, total, totalPages } }` (`pageSize <= 50`). Existing Phase 2D admin list routes (`GET /api/v1/admin/applications`, `GET /api/v1/admin/documents`) return `{ items, total }` and are preserved without breaking changes.
- **Error Envelope:** `{ error: { code, message } }`. Handle `401` (redirect `/login`), `403` (forbidden view), `404` (not found / revoked), `409` (state conflict / refresh), `429` (rate limit cooldown), `503` (service unavailable).

---

## 5. Backend Responsibilities for Discoverability (SEO / SXO / AEO / GEO / AIO / Local SEO / CRO / E-E-A-T)
*(Technical data readiness only; no search ranking or visibility guarantees are implied.)*
- **Dynamic Metadata & Canonical URLs:** `GET /api/v1/public/pharmacies/[slug]` supplies `displayName`, `district`, `city`, `pharmacyType`, `status`, `lastStockPublishedAt`, and canonical `slug`.
- **Slug Redirects:** Query `public_pharmacy_slug_redirects` (`old_slug -> current_slug`) so SSR pages issue `308 Permanent Redirect` to canonical `/pharmacies/[current_slug]`.
- **Sitemap & Crawlability Data:** Public listing query provides active `approved_active` slugs + `updated_at`/`last_stock_published_at` for `sitemap.xml` generation; `robots.txt` blocks `/admin`, `/pharmacy`, `/api`, `/auth`, and `/login`–`/reset-password`.
- **Structured Data (`Pharmacy` / `LocalBusiness` JSON-LD) & E-E-A-T:** Backend exposes curated `public_pharmacy_licences` (`form_type`, `licence_number`, `verification_status`) and `public_pharmacy_pharmacists` (gated on `OQ-03`/DPDP), plus `publishedAt` freshness timestamps and neutral platform-verification disclaimers (never claiming government/FSDA endorsement).
