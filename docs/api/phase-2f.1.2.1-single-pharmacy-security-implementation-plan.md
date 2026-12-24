# Phase 2F.1.2.1 — Single-Pharmacy Storefront Security Implementation Plan

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.1 — Planning & Security Review Only *(Zero code, SQL, migration, env, or test edits)*  
**Date:** December 24, 2026  

---

## 1. Storefront Data-Access Design Comparison

| Criterion | Design A: Server-Side Query via Least-Privileged Role (`anon` / `authenticated`) | Design B: Parameterless `SECURITY DEFINER` RPC + Server Identity Cross-Check |
| :--- | :--- | :--- |
| **PostgREST / `anon` Exposure** | Requires `GRANT SELECT` to `anon` on `public_*` views or `pharmacies`. Because `NEXT_PUBLIC_SUPABASE_ANON_KEY` is public in the browser, `anon` can query PostgREST directly and enumerate all tenants unless every view is rewritten to singleton scope. | All 5 multi-tenant `public_*` views are `REVOKE`d from `anon, authenticated`. The RPC takes **zero** parameters, reads a non-public `platform_settings` key (`client_pharmacy_slug`), and is granted **only** to `service_role`. |
| **Refactors / Drift Risk** | Low if views are strictly column-projected, but `anon` cannot read base `pharmacies` directly (`REVOKE ALL ... FROM anon` in `20261224000003:95`). | Very low: SQL function body enforces exact column projection and singleton filter in one atomic database boundary, immune to TypeScript `.select('*')` drift. |
| **Verdict** | **Not recommended** without rewriting all 5 public views into singleton views. | **Recommended** (provides defense-in-depth at both DB and Next.js layers). |

---

## 2. Explicit Assessment of `service_role` Bypass Risks

Using `createSupabaseAdminClient()` (`service_role`) directly against base tables (`pharmacies`, `pharmacy_licences`, `pharmacy_pharmacist_assignments`, `documents`) **bypasses all PostgreSQL RLS policies, column-level `GRANT`s, and curated view filters**. Relying solely on a TypeScript `.select(...)` allowlist is **not** a sufficient security boundary because:
1. A future `.select('*')`, missing `.eq('slug', ...)` filter, or nested relation expansion (`select('*, pharmacy_memberships(*)')`) immediately leaks cross-tenant PII, `legal_name`, `review_note`, `uploaded_by`, or draft stock.
2. Any bug in query-parameter forwarding could turn a `service_role` query into an arbitrary-tenant oracle.

**Mitigation:** Do **not** run ad-hoc `service_role` table queries for the storefront. Instead, `storefront.service.ts` calls a **parameterless `SECURITY DEFINER` RPC** (`app_internal.get_configured_storefront()` or `public.get_configured_storefront()`) whose SQL body enforces the allowlist and singleton filter, and then cross-checks `row.slug === getClientPharmacySlug()` in TypeScript before returning.

---

## 3. Recommended RPC Specification (`Migration 000015`)

- **Function Name:** `public.get_configured_storefront()` *(parameterless)*
- **Ownership:** `postgres` (created by migration runner).
- **`SECURITY DEFINER` & `search_path`:** `SECURITY DEFINER SET search_path = ''` (empty `search_path`) with every table, enum, and function explicitly schema-qualified (`public.pharmacies`, `public.platform_settings`, `public.documents`, `public.pharmacy_licences`, `public.pharmacy_pharmacist_assignments`, `public.pharmacy_status`, `public.bucket_type`, `public.doc_category`, `public.document_review_status`, `public.malware_scan_status`), eliminating any object-shadowing risk.
- **`EXECUTE` Grants:**
  ```sql
  REVOKE ALL ON FUNCTION public.get_configured_storefront() FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.get_configured_storefront() TO service_role;
  ```
- **RLS Interaction:** Runs as `postgres` to read `public.platform_settings` (`key = 'client_pharmacy_slug'`, `is_public = false`), `public.pharmacies`, `public.documents`, `public.pharmacy_licences`, and `public.pharmacy_pharmacist_assignments`, while enforcing `p.status IN ('approved_active'::public.pharmacy_status, 'suspended'::public.pharmacy_status, 'permanently_closed'::public.pharmacy_status)` and `public.platform_settings` `public_stock_enabled` (`false` by default). Zero dynamic SQL.
- **Explicit Column Allowlist:**
  - `approved_active`: `slug`, `display_name`, `pharmacy_type`, `status`, `address_line`, `district`, `city`, `pincode`, `public_phone`, `public_email`, `operating_hours`, `description`, `storefront_image_doc_id` (only when `public_media`, `storefront_image_approved`, `approved`, `clean`, not deleted, not expired), `last_stock_published_at`, `licences` (excluding `issued_on`, `retention_due_on`, `document_id`), `pharmacists` (text credentials only; **zero photo URLs**), `stock_enabled` (`false` by default).
  - `suspended` / `permanently_closed`: `slug`, `display_name`, `pharmacy_type`, `status`; all location, contact, hours, description, image, stock, licence, and pharmacist fields redacted to `null` / `[]`.
  - `draft` / `pending_review` / `needs_correction` / `temporarily_unpublished` / `rejected`: returns empty (`null` -> `404`).
- **Tenant Isolation & Enumeration Resistance:** Zero user parameters; cannot be probed for other slugs via Next.js or PostgREST.

---

## 4. Server-Only `CLIENT_PHARMACY_SLUG` Configuration

- Add `CLIENT_PHARMACY_SLUG` to `src/lib/env.server.ts` (`server-only`, **never** `NEXT_PUBLIC_*`) and `.env.example` (placeholder only).
- `getClientPharmacySlug()` validates against `slugSchema` (`/^[a-z0-9]+(?:-[a-z0-9]+)*$/`).
- **Fail-Closed Behavior:** If `CLIENT_PHARMACY_SLUG` is missing, malformed, or does not match the slug returned by `get_configured_storefront()`, throw `ApiError(503, 'STOREFRONT_NOT_CONFIGURED', 'Storefront configuration is unavailable.')`. Request query params/headers can never override it.

---

## 5. `GET /api/v1/public/storefront` Endpoint Plan

- **Route:** `src/app/api/v1/public/storefront/route.ts` (`dynamic = 'force-dynamic'`, `revalidate = 0`).
- **Rate Limit:** `enforceAuthRateLimit('public_storefront', getTrustedClientIp(request.headers))` (`120 req / 60s`) before any validation or DB call; fails closed (`503`) in production without Upstash.
- **Query Validation:** Reject any query parameter (`searchParams.size > 0`) with `400 UNSUPPORTED_FILTER`.
- **Responses:** `200` (`PublicStorefrontPayload`), `400 UNSUPPORTED_FILTER`, `404 NOT_FOUND` (unapproved/unpublished), `429 RATE_LIMITED`, `500 STOREFRONT_QUERY_FAILED` / `INTERNAL_ERROR`, `503 RATE_LIMITER_UNAVAILABLE` / `STOREFRONT_NOT_CONFIGURED`.
- **Headers (All Responses):** `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`.

---

## 6. Retirement of `GET /api/v1/public/pharmacies`

- Update `src/app/api/v1/public/pharmacies/route.ts` to enforce IP rate limit (`public_directory`), then return `410 Gone` (`{ error: { code: 'ENDPOINT_RETIRED', message: 'Public pharmacy directory is not enabled for this single-pharmacy storefront.' } }`) with `no-store` headers.
- Update `docs/api/api-endpoint-inventory.md` and `docs/api/frontend-backend-integration-contract.md` to mark the directory retired, while preserving Phase 2F.1.1–2F.1.1.3 audit documents intact.

---

## 7. Public SQL Views & Consumer Review (`Migration 000015`)

| View | Known Consumers in Repo | Impact of `REVOKE SELECT ... FROM anon, authenticated` |
| :--- | :--- | :--- |
| `public_pharmacy_profiles` | `directory.service.ts` (retiring to `410`); `test-document-integration.mjs:433` (`admin`/service-role); `test-profile-and-concurrency.mjs:381` (**`anonClient`** — must be updated to assert `anon` denial + verify projection via `admin`); `01_rls_and_integrity_tests.sql` (`postgres`) | **Zero breakage** once `directory.service.ts` is retired, `test-profile-and-concurrency.mjs:381` is updated (`STR-AUD-01`), and `storefront.service.ts` uses `get_configured_storefront()`. |
| `public_pharmacy_slug_redirects` | None in `src/` | **Zero breakage** |
| `public_pharmacy_licences` | `01_rls_and_integrity_tests.sql` (`postgres` metadata check only) | **Zero breakage** |
| `public_pharmacy_pharmacists` | None in `src/` | **Zero breakage** |
| `public_published_stock` | None in `src/` | **Zero breakage** |

Migration `000015` (production-safe schema, function, and privilege changes ONLY — **zero demo data**):
1. `REVOKE SELECT ON public.public_pharmacy_profiles, public.public_pharmacy_slug_redirects, public.public_pharmacy_licences, public.public_pharmacy_pharmacists, public.public_published_stock FROM anon, authenticated;`
2. Insert **neutral, non-demo** `platform_settings` defaults: `('client_pharmacy_slug', 'null'::jsonb, false)` *(unconfigured sentinel; fails closed `503 STOREFRONT_NOT_CONFIGURED` until explicitly set)* and `('public_stock_enabled', 'false'::jsonb, false)` *(with `ON CONFLICT (key) DO NOTHING`)*. **Never** insert `Aarogya Pharmacy` or `aarogya-pharmacy-demo` in any migration.
3. Create `public.get_configured_storefront()` with `SECURITY DEFINER`, `SET search_path = ''`, fully qualified `public.*` references, `postgres` ownership, and `GRANT EXECUTE ... TO service_role` only. If `client_pharmacy_slug` is `null`/empty/missing, it returns zero rows and the API fails closed (`503 STOREFRONT_NOT_CONFIGURED`).
4. Preserve all 20 RLS policies, Storage `private_docs` / `public_media` protections, and all `validate-migrations.mjs` structural assertions untouched.
5. Update `src/types/database.ts` (`Database['public']['Functions']['get_configured_storefront']` with `Args: Record<string, never>` and explicit `Returns` row type) so `tsc --noEmit` passes without `any` casts (`STR-AUD-03`).
6. Confirm `medicine_categories`, `medicines`, and `platform_settings (is_public = true)` remain non-tenant and expose zero pharmacy enumeration paths (`STR-AUD-04`).

---

## 8. Migration Rollback & Recovery Strategy *(Not Executed)*

- **Critical Rule:** Never roll back `000015` by re-running `GRANT SELECT ... TO anon, authenticated` on the 5 multi-tenant `public_*` views, as that would immediately reopen cross-tenant PostgREST enumeration.
- **Safe Recovery:** If `get_configured_storefront()` has a defect, deploy a forward-fix migration (`000016`) replacing the function body while keeping `REVOKE SELECT ... FROM anon, authenticated` intact; if emergency rollback is required, revoke `EXECUTE` on `get_configured_storefront()` (failing closed to `503`) rather than re-opening multi-tenant `anon` views.

---

## 9. Local-Only Fictional Demo Seed Strategy

- **Separate Manual Local-Only Seed (`supabase/demo-seed.local.sql`):** `supabase/config.toml` has no `[db.seed]` section, and `supabase db push` executes only `supabase/migrations/*.sql`. Placing demo data in a separate `supabase/demo-seed.local.sql` (outside `supabase/migrations/` and outside `supabase/seed.sql`) guarantees it is **never** executed automatically by production migrations or `supabase db reset`. It is applied manually only to `127.0.0.1:55322` during local development.
- **Demo Contents:** Inserts **only** `Aarogya Pharmacy` (`slug = 'aarogya-pharmacy-demo'`, `status = 'approved_active'`, `address_line = 'Shop 12, Demo Market, Gomti Nagar'`, `city = 'Lucknow'`, `district = 'Lucknow'`, `pincode = '226010'`, `public_phone = '0000000000'`, `public_email = 'demo@example.invalid'`, `operating_hours = '{"daily": "9 AM–9 PM"}'`), and updates `platform_settings` `client_pharmacy_slug` to `'"aarogya-pharmacy-demo"'::jsonb` locally only.
- **Zero fabricated licences or UPPC registration numbers** (`licences: []`, `pharmacists: []`). Public stock disabled (`public_stock_enabled = false`); pharmacist photos deferred (`FND-2F0-01` + DPDP).

---

## 10. Verification & Test Plan

1. **Unit Tests (`scripts/test-public-storefront-unit.mjs`):** `getClientPharmacySlug()` valid/missing/malformed (`503`); `GET /api/v1/public/storefront` rejects `?slug=other` (`400`); allowlist mapper excludes `id`, `legal_name`, `object_path`, `issued_on`, `retention_due_on`; `suspended`/`permanently_closed` redaction; `stockEnabled: false`; `503`/`500` error shapes & `no-store` headers; `GET /api/v1/public/pharmacies` returns `410 ENDPOINT_RETIRED`.
2. **Database Privilege Tests (`pgTAP` / SQL):** `anon` and `authenticated` receive `42501` (`permission denied`) on `SELECT` from all 5 `public_*` views and on `EXECUTE` of `public.get_configured_storefront()`.
3. **HTTP + Local Supabase Integration Tests (`scripts/test-public-storefront-integration.mjs`):**
   - Resolves `aarogya-pharmacy-demo` (`200`) with `licences: []`, `pharmacists: []`, `stockEnabled: false`.
   - Rejects `?slug=other` (`400`), returns `404` on `draft`/`pending_review`/`temporarily_unpublished`, returns `200` neutral redacted response on `suspended`/`permanently_closed`.
   - Verifies promoted `public_media` storefront image (`200` via `/api/v1/public/documents/[id]`) and post-revocation denial (`404`).
   - Verifies `429 RATE_LIMITED` (`public_storefront`) and `410 ENDPOINT_RETIRED` on `/api/v1/public/pharmacies`.
4. **Regression & Security Verification Checklist:**
   - Update `scripts/test-profile-and-concurrency.mjs:381` to assert `anonClient` receives `42501`/permission denied on `public_pharmacy_profiles` while `admin` verifies `description` exposure and `legal_name` exclusion (`STR-AUD-01`).
   - Verify `medicine_categories`, `medicines`, and `platform_settings (is_public = true)` expose zero pharmacy enumeration paths (`STR-AUD-04`).
   - Run `npm run format:check`, `npm run lint`, `npm run typecheck` (`tsc --noEmit`), `node scripts/validate-migrations.mjs`, and `npx next build --webpack`.
