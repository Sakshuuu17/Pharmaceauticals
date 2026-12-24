# Phase 2F.1.2.3 — Security Plan Corrections Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.3 — Plan Corrections Only *(Zero source, SQL, migration, test, or env edits)*  
**Overall Verdict:** **`PASS`**  
**Date:** December 24, 2026  

---

## 1. Finding-by-Finding Resolution

| ID | Severity | Resolution Summary |
| --- | :---: | :--- |
| **`STR-AUD-01`** | **MEDIUM** | **Resolved in Plan:** Verified `scripts/test-profile-and-concurrency.mjs:381` is the sole `anonClient` query against `public_pharmacy_profiles` outside `test-public-directory-integration.mjs` (which tests the retiring `/api/v1/public/pharmacies` route). Updated the plan so `test-profile-and-concurrency.mjs:381` will assert `anonClient` denial (`42501`) on `public_pharmacy_profiles` and verify `description` exposure / `legal_name` exclusion via `admin` (without restoring `anon`/`authenticated` `SELECT`). |
| **`STR-AUD-02`** | **MEDIUM** | **Resolved in Plan:** Updated `public.get_configured_storefront()` specification to require `SECURITY DEFINER SET search_path = ''` with every table, enum, and function explicitly schema-qualified (`public.*`), `REVOKE ALL ... FROM PUBLIC, anon, authenticated`, `GRANT EXECUTE ... TO service_role` only, zero caller-supplied parameters, explicit allowlist, and zero dynamic SQL. |
| **`STR-AUD-03`** | **LOW** | **Resolved in Plan:** Verified `src/types/database.ts` (`Database['public']['Functions']`) and `scripts/validate-migrations.mjs`. Specified explicit `get_configured_storefront` typing (`Args: Record<string, never>`, explicit `Returns` row type) so `tsc --noEmit` and `validate-migrations.mjs` pass cleanly. |
| **`STR-AUD-04`** | **INFO** | **Preserved in Checklist:** `medicine_categories`, `medicines`, and `platform_settings (is_public = true)` remain non-tenant and are included in the final security verification checklist. |

---

## 2. Updated Implementation Sequence (For Approved Next Phase)

1. **Migration `000015` & Local Demo Seed:** Revoke `anon, authenticated` `SELECT` on all 5 `public_*` views; add non-public `platform_settings` (`client_pharmacy_slug`, `public_stock_enabled = false`); create `public.get_configured_storefront()` (`SET search_path = ''`, `service_role` `EXECUTE` only); add local-only `Aarogya Pharmacy` (`aarogya-pharmacy-demo`) demo seed with zero fabricated licences/pharmacist registrations.
2. **Types & Config:** Update `src/types/database.ts`, `src/lib/env.server.ts` (`CLIENT_PHARMACY_SLUG`, `getClientPharmacySlug()`), `.env.example`, and `src/lib/security/rate-limit.ts` (`public_storefront: 120/60s`).
3. **Service & Routes:** Implement `src/services/public/storefront.service.ts` and `GET /api/v1/public/storefront`; retire `GET /api/v1/public/pharmacies` to `410 ENDPOINT_RETIRED`; update `docs/api/api-endpoint-inventory.md` & `frontend-backend-integration-contract.md`.
4. **Tests & Quality Gates:** Update `scripts/test-profile-and-concurrency.mjs:381` (`STR-AUD-01`) and `test-public-directory-integration.mjs` (`410`); add `test-public-storefront-unit.mjs`, `test-public-storefront-integration.mjs`, and pgTAP/DB privilege tests (`42501`); run `format:check`, `lint`, `typecheck`, `validate-migrations.mjs`, and `next build --webpack`.

---

## 3. Exact Files Changed, Remaining Risks & Git Status

- **Modified:** `docs/api/phase-2f.1.2.1-single-pharmacy-security-implementation-plan.md`
- **Created:** `docs/api/phase-2f.1.2.3-security-plan-corrections.md`
- **Remaining Risks / Assumptions:** Public stock remains disabled (`false`) and pharmacist photos remain deferred (`FND-2F0-01` + DPDP); `Aarogya Pharmacy` is fictional local dev data only; live Upstash Redis and Vercel Edge remain unverified locally.
- **Git Baseline & Working Tree:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`; `M src/lib/security/rate-limit.ts`, `?? docs/api/`, `?? scripts/test-public-directory-*.mjs`, `?? src/app/api/v1/public/pharmacies/`, `?? src/lib/validation/public.ts`, `?? src/services/public/`.
