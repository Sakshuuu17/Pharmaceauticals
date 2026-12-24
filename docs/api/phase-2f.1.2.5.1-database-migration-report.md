# Phase 2F.1.2.5.1 — Database Migration & Security Implementation Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.5.1 — Database Migration `000015` & DB Security Verification  
**Overall Verdict:** **`PASS`**  
**Date:** December 24, 2026  

---

## 1. Exact Migration Changes (`supabase/migrations/20261224000015_single_pharmacy_storefront_rpc.sql`)

1. **Five-View Privilege Revocation:** Revoked `SELECT` from `anon` and `authenticated` on `public_pharmacy_profiles`, `public_pharmacy_slug_redirects`, `public_pharmacy_licences`, `public_pharmacy_pharmacists`, and `public_published_stock`.
2. **Neutral Private `platform_settings` Keys:** Inserted `('client_pharmacy_slug', 'null'::jsonb, false)` and `('public_stock_enabled', 'false'::jsonb, false)` with `ON CONFLICT (key) DO NOTHING`. Zero `Aarogya Pharmacy` records or `aarogya-pharmacy-demo` defaults were inserted.
3. **Parameterless `SECURITY DEFINER` RPC (`public.get_configured_storefront()`):**
   - `OWNER TO postgres`, `SECURITY DEFINER`, `SET search_path = ''`, all object references schema-qualified (`public.*`), zero caller-supplied parameters, zero dynamic SQL.
   - `REVOKE ALL ON FUNCTION public.get_configured_storefront() FROM PUBLIC, anon, authenticated;`
   - `GRANT EXECUTE ON FUNCTION public.get_configured_storefront() TO service_role;`
   - Projects an explicit allowlist (`slug`, `display_name`, `pharmacy_type`, `status`, `address_line`, `district`, `city`, `pincode`, `public_phone`, `public_email`, `operating_hours`, `description`, `storefront_image_doc_id`, `last_stock_published_at`, `licences`, `pharmacists`, `stock_enabled`) — omitting `id`, `legal_name`, `issued_on`, `retention_due_on`, `document_id`, `object_path`, `public_photo_doc_id`, staff/membership/audit data, and photo URLs.
   - Returns `0` rows when `client_pharmacy_slug` is `null`/invalid or the pharmacy is inactive/unpublished (`draft`, `pending_review`, `temporarily_unpublished`, `rejected`), and redacts location/contact/hours/image/licences/pharmacists/stock when `suspended` or `permanently_closed`.

---

## 2. Database & Regression Test Results (0 Failed, 0 Skipped)

| Check | Command | Result |
| --- | --- | --- |
| **pgTAP RLS & Privilege Suite (`44/44`)** | `supabase test db` (`supabase/tests/01_rls_and_integrity_tests.sql`) | **PASS** (`44/44` — `33` existing + `11` new M015 tests) |
| **Migration Validator (`15` migrations)** | `node scripts/validate-migrations.mjs` | **PASS** (`15` migrations, `20/20` RLS tables) |
| **Stock Concurrency Regression** | `node scripts/test-stock-concurrency.mjs` | **PASS** (`2/2` concurrent, `1` current snapshot invariant, `2` audits) |
| **Storage HTTP API Regression** | `node scripts/test-storage-http-api.mjs` | **PASS** (`6/6` checks) |
| **Prettier Format Check** | `npm run format:check` | **PASS** (`0`) |

---

## 3. Rollback Analysis & Remaining Limitations

- **Migration Rollback:** Safe rollback revokes `EXECUTE` on `public.get_configured_storefront()` (or replaces it forward in `000016`) **without** re-granting `SELECT` to `anon, authenticated` on the five multi-tenant views, ensuring public tenant enumeration cannot be reopened.
- **Expected Transitional Impact:** Because `directory.service.ts` and `test-profile-and-concurrency.mjs:381` still reference `public_pharmacy_profiles` with `anon` until the next approved API/test subphase, those two application-layer callers are deferred to the API implementation subphase as planned.
- **Files Created / Modified:**
  - Created: `supabase/migrations/20261224000015_single_pharmacy_storefront_rpc.sql`, `docs/api/phase-2f.1.2.5.1-database-migration-report.md`
  - Modified: `supabase/tests/01_rls_and_integrity_tests.sql`
- **Non-Mutation Confirmation:** Zero edits to `src/`, `src/types/database.ts`, `.env*`, `supabase/seed.sql`, or demo seed files; no commits, pushes, deployments, or production Supabase operations.
