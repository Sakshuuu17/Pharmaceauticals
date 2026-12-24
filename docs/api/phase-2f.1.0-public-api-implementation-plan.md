# Phase 2F.1.0 — Public API Implementation Readiness & Detailed Execution Plan

> **Historical Notice (Superseded):** The multi-pharmacy public directory (`GET /api/v1/public/pharmacies`) and multi-tenant `/pharmacies/[slug]` / `/medicines/search` plans below were superseded by the **Phase 2F.1.2 Single-Pharmacy Public Storefront** architecture (`GET /api/v1/public/storefront`, `GET /api/v1/public/pharmacies` retired `410 ENDPOINT_RETIRED`, Migration `000015`). Preserved for historical audit traceability.

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `c04a935`)  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Target Supabase (Untouched):** `https://flqlisjpwtfgykqnffrf.supabase.co`  
**Phase:** 2F.1.0 — Planning & Inspection Only *(Zero code, SQL, test, or config edits)*  
**Date:** December 24, 2026  
**Overall Verdict:** **`CONDITIONAL PASS`** *(Ready to begin Phase 2F.1.1 Public Pharmacy Directory API upon explicit approval; open business/legal decisions and production infrastructure blockers remain documented.)*

---

## 1. Executive Summary & Git Baseline
- **Git Baseline:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`; `docs/api/` contains the 8 Phase 2F.0–2F.0.2 planning/audit documents.
- **Verified Existing Capabilities:** `14` SQL migrations, `20/20` RLS-enabled tables, `5` curated `public_*` views, private `private_docs` & `public_media` buckets, controlled public document delivery (`GET`/`HEAD /api/v1/public/documents/[id]`), and fail-closed Upstash REST rate limiting (`src/lib/security/rate-limit.ts`).
- **Missing Implementation:** Public directory (`GET /api/v1/public/pharmacies`), public storefront detail (`GET /api/v1/public/pharmacies/[slug]`), public published stock (`GET /api/v1/public/medicines/search`), and public complaint submission (`POST /api/v1/public/complaints`).

---

## 2. Database & RLS Dependencies
- **Views Used (Anon-Readable via `createSupabaseServerClient()` / anon client):**
  - `public_pharmacy_profiles` (uses `idx_pharmacies_status_location`, `idx_pharmacies_pincode`, `idx_pharmacies_display_name_trgm`)
  - `public_pharmacy_slug_redirects` (`old_slug` unique index)
  - `public_pharmacy_licences`
  - `public_pharmacy_pharmacists` *(note `FND-2F0-01`: `approved_photo_path` is stale; public pharmacist photos are deferred)*
  - `public_published_stock` (`uq_stock_snapshot_current_per_pharmacy`)
- **Server-Only Table (`complaints`):** `REVOKE ALL FROM anon, authenticated` (`20261224000009:68`); `POST /api/v1/public/complaints` requires `createSupabaseAdminClient()` server-side after rate-limiting and Zod validation, plus `audit_logs` insert.
- **Freshness Threshold:** `platform_settings` (`stale_stock_days`) — provisional default (`7` days) is configurable by `super_admin`, while the final policy threshold remains an open product/regulatory decision (`OQ-07` / product policy).

---

## 3. Proposed Public Endpoint Contracts

### 3.1 `GET /api/v1/public/pharmacies` (Phase 2F.1.1)
- **Purpose:** Search/filter active public pharmacy directory.
- **Access:** Public (`none`), IP rate-limited (`60/min/IP` via Upstash REST; `503` in prod if unavailable).
- **Query Params (Zod):** `q` (optional trimmed string, `2..80` chars, escaped for ILIKE wildcards `%`/`_`), `district` (`2..60`), `city` (`2..60`), `pincode` (`/^[1-9][0-9]{5}$/`), `type` (`retail` | `wholesale` | `hospital` | `jan_aushadhi`), `sort` (`name_asc` | `recent_stock` allowlist), `page` (`>= 1`), `pageSize` (`1..50`, default `20`).
- **Response (`200`):** `{ items: PublicPharmacyCard[], pagination: { page, pageSize, total, totalPages } }`.
- **Errors:** `400 VALIDATION_ERROR`, `429 RATE_LIMITED`, `500 INTERNAL_ERROR`, `503 RATE_LIMITER_UNAVAILABLE`.
- **Caching:** `dynamic = 'force-dynamic'`; `Cache-Control: public, s-maxage=30, stale-while-revalidate=60` (or `no-store` for filtered searches; never caches private/tenant data).

### 3.2 `GET /api/v1/public/pharmacies/[slug]` (Phase 2F.1.2)
- **Purpose:** Public storefront detail, slug redirect lookup, active licences, verified pharmacists (text fields only, photo URL omitted until `FND-2F0-01` + `OQ-03`/DPDP), and current published stock summary.
- **Access:** Public (`none`), IP rate-limited (`120/min/IP`).
- **Validation:** `slugSchema` (`404` on invalid/missing/unpublished to prevent enumeration).
- **Behavior:**
  1. Check `public_pharmacy_profiles` by `slug`. If `suspended` or `permanently_closed`, return neutral status card with `address_line`, `public_phone`, `public_email`, `operating_hours`, `storefront_image_doc_id`, licences, pharmacists, and stock all `null`/`[]`.
  2. If not found, check `public_pharmacy_slug_redirects` by `old_slug`; if found, return `{ redirectToSlug: current_slug }` (or `308` on SSR page).
  3. If `approved_active`, fetch `public_pharmacy_licences`, `public_pharmacy_pharmacists` (omitting `approved_photo_path`), and `public_published_stock` (paginated/capped) + `publishedAt` + `isStale` + `staleThresholdDays`.
- **Caching:** `Cache-Control: no-store, private, no-cache, max-age=0` (ensures immediate suspension/revocation visibility).

### 3.3 `GET /api/v1/public/medicines/search` (Phase 2F.1.3)
- **Purpose:** Search published medicine availability (`public_published_stock` only — never draft `stock_records` or non-current snapshots).
- **Access:** Public (`none`), IP rate-limited (`60/min/IP`).
- **Validation:** `q` (required, `2..80` chars, escaped), `district` (optional), `category` (slug), `availability` (optional enum), `page`, `pageSize` (`1..50`, default `20`).
- **Response (`200`):** `{ items: PublicStockItem[], disclaimer: "Published snapshot — not live POS inventory.", pagination }`.
- **Minimization:** Expose `quantity_optional` only if explicitly enabled by approved product policy (`OQ-07`); otherwise omit or gate behind `platform_settings`. Never expose `ptr_optional`/`ptc_optional` unless `enable_hospital_ptr_ptc = true` AND `pharmacy_type = 'hospital'`.

### 3.4 `POST /api/v1/public/complaints` (Phase 2F.1.4)
- **Purpose:** Submit public accuracy complaint or correction.
- **Access:** Public (`none`), strict IP rate-limit (`5/hr/IP`), optional CAPTCHA/Turnstile hook (deferred to prod config).
- **Validation:** `pharmacySlug` (`slugSchema`), `category` (`complaint_category` enum), `description` (`10..2000` chars), `reporterContactOptional` (`<= 160` chars).
- **Behavior:** Verify `pharmacySlug` exists in `public_pharmacy_profiles`; insert into `complaints` with server-generated `ticket_code` (`CMP-...`) and `status = 'open'`; write `audit_logs` (`complaint.submitted`, `actor_role = 'anonymous'`). Never return other complaints or internal IDs; return `201 { ok: true, ticketCode }`.

---

## 4. Public Data Classification & Security Controls
- **Publicly Publishable (Curated Views):** `display_name`, `slug`, `pharmacy_type`, `status`, `address_line`, `district`, `city`, `pincode`, `operating_hours`, `description`, `storefront_image_doc_id` (`/api/v1/public/documents/[id]`), `last_stock_published_at`, verified `licence_number` / `form_type` / `verification_status`.
- **Private / Excluded:** `legal_name`, `issued_on`, `retention_due_on`, `storefront_image_path`, `object_path`, `pharmacist_registry`, `pharmacy_memberships`, `pharmacy_applications`, `stock_records`, `audit_logs`, `review_note`, `uploaded_by`, `published_by`.
- **Deferred (Legal/Privacy Gate):** `public_pharmacy_pharmacists` photo URLs (`FND-2F0-01` + `OQ-03` + DPDP) and `public_phone`/`public_email` consent basis.
- **Directory & Stock Defenses:** Strict Zod bounds (`q <= 80`, `pageSize <= 50`), escaped ILIKE patterns, allowlisted `sort` enums, `no-store` on mutable status/stock/delivery routes, fail-closed Upstash REST (`503` in prod when unconfigured).

---

## 5. SEO / Discoverability Data Support *(Technical Readiness Only — No Ranking Guarantees)*
- `GET /api/v1/public/pharmacies` & `[slug]` supply `displayName`, `description`, `district`, `city`, `pincode`, `operatingHours`, `lastStockPublishedAt`, `slug`, `redirectToSlug` (`308`), licence metadata, and neutral verification disclaimers for SSR metadata, `sitemap.xml`, `robots.txt`, and `Pharmacy` JSON-LD.

---

## 6. Security Test Plan (Required for Each Subphase)
Every endpoint subphase must include integration & unit tests covering:
- Anonymous `200` on `approved_active`, `404` on `draft`/`pending_review`/`temporarily_unpublished`, neutral redacted response on `suspended`/`permanently_closed`.
- Malformed UUID/slug/pincode/oversized `q`/`pageSize > 50` -> `400`.
- Wildcard/SQL-injection strings in `q` (`%`, `_`, `' OR 1=1`) -> safely escaped, `200` empty or literal match.
- Draft `stock_records` and non-current snapshots never returned (`0` leakage).
- Sensitive fields (`legal_name`, `object_path`, `issued_on`, `retention_due_on`, `published_by`) absent from JSON payloads.
- Rate-limit `429` and fail-closed `503` (`VERCEL_ENV=production` without Upstash).
- Concurrent `publish_stock_snapshot` while querying `/public/medicines/search`.

---

## 7. Subphase Implementation Sequence

1. **Phase 2F.1.1 — Public Pharmacy Directory API (`GET /api/v1/public/pharmacies`):**
   - *Files:* `src/lib/validation/public.ts`, `src/services/public/directory.service.ts`, `src/app/api/v1/public/pharmacies/route.ts`, `scripts/test-public-directory.mjs`.
   - *Exclusions:* No detail, stock, complaint, or pharmacist photo routes.
2. **Phase 2F.1.2 — Public Pharmacy Storefront Detail API (`GET /api/v1/public/pharmacies/[slug]`):**
   - *Files:* `src/services/public/storefront.service.ts`, `src/app/api/v1/public/pharmacies/[slug]/route.ts`, `scripts/test-public-storefront.mjs`.
   - *Exclusions:* No pharmacist photo delivery (`FND-2F0-01` deferred).
3. **Phase 2F.1.3 — Public Stock Search API (`GET /api/v1/public/medicines/search`):**
   - *Files:* `src/services/public/stock-search.service.ts`, `src/app/api/v1/public/medicines/search/route.ts`, `scripts/test-public-stock.mjs`.
4. **Phase 2F.1.4 — Public Complaint Submission API (`POST /api/v1/public/complaints`):**
   - *Files:* `src/services/public/complaint.service.ts`, `src/app/api/v1/public/complaints/route.ts`, `scripts/test-public-complaints.mjs`.
5. **Phase 2F.1.5 — Independent Security Audit & Regression Verification:**
   - Full audit of 2F.1.1–2F.1.4 + existing Phase 2D/2E suites.

---

## 8. Open Decisions, External Blockers & Phase 2F.1.1 Readiness
- **Deferred:** `FND-2F0-01` (pharmacist photos), `FND-2F0-02` (`requestId` correlation), live Upstash Redis, production `MalwareScanner` AV, Vercel Edge CDN `no-store` verification, and `OQ-01`–`OQ-07` / `OQ-20`–`OQ-22` / DPDP / FSDA approvals.
- **Phase 2F.1.1 Readiness Verdict:** **`CONDITIONAL PASS`** — Safe to begin **Phase 2F.1.1** (`GET /api/v1/public/pharmacies`) locally upon explicit user approval.
