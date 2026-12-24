# Phase 2F.1.2.4 — Final Implementation Plan Safety Review

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.4 — Final Deployment-Safety Review *(Documentation/Plan Only)*  
**Overall Verdict:** **`PASS`** *(Ready for implementation approval)*  
**Date:** December 24, 2026  

---

## 1. Critical Issue Resolved: Demo Data / Production Migration Separation

- **Previous Risk:** `phase-2f.1.2.1-single-pharmacy-security-implementation-plan.md` previously included `('client_pharmacy_slug', '"aarogya-pharmacy-demo"'::jsonb, false)` inside Migration `000015`.
- **Corrected Migration `000015` Scope (Production-Safe Only):**
  - Contains **only** schema, function, privilege, and neutral access-control changes:
    1. `REVOKE SELECT ON public.public_pharmacy_profiles, public.public_pharmacy_slug_redirects, public.public_pharmacy_licences, public.public_pharmacy_pharmacists, public.public_published_stock FROM anon, authenticated;`
    2. Inserts neutral `platform_settings` defaults: `('client_pharmacy_slug', 'null'::jsonb, false)` and `('public_stock_enabled', 'false'::jsonb, false)`.
    3. Creates `public.get_configured_storefront()` (`SECURITY DEFINER SET search_path = ''`, `postgres`-owned, `REVOKE ALL ... FROM PUBLIC, anon, authenticated`, `GRANT EXECUTE ... TO service_role`).
  - **Zero** `Aarogya Pharmacy` records and **zero** `aarogya-pharmacy-demo` defaults exist in Migration `000015`. Missing/`null` `client_pharmacy_slug` returns zero rows and fails closed (`503 STOREFRONT_NOT_CONFIGURED`).

---

## 2. Local-Only Demo Seed Verification (`supabase/config.toml`)

- **Inspected `supabase/config.toml`:** Confirmed there is no `[db.seed]` section, and Supabase CLI's `supabase db push` executes only `supabase/migrations/*.sql`.
- **Safer Manual Local-Only Procedure:** Fictional `Aarogya Pharmacy` data and the local `platform_settings` `client_pharmacy_slug` update will reside in `supabase/demo-seed.local.sql` (outside `supabase/migrations/` and outside `supabase/seed.sql`), applied **manually** only against local `127.0.0.1:55322`. It cannot be executed automatically by production migration deployment.

---

## 3. Configuration & Security Recheck

- **Server-Only Identity:** `CLIENT_PHARMACY_SLUG` resides exclusively in `src/lib/env.server.ts` (never `NEXT_PUBLIC_*`), fails closed (`503`) if missing/malformed or mismatched against `platform_settings`, and cannot be overridden by request parameters.
- **`SECURITY DEFINER` Hardening:** `SET search_path = ''`, fully schema-qualified `public.*` objects, `postgres` ownership, `EXECUTE` granted only to `service_role`, zero caller parameters, zero dynamic SQL.
- **Public Views & Affected Tests:** All 5 `public_*` views are revoked from `anon, authenticated`; `scripts/test-profile-and-concurrency.mjs:381` is planned to assert `anonClient` denial (`42501`) + `admin` projection check; `GET /api/v1/public/pharmacies` is planned to retire to `410 ENDPOINT_RETIRED`.
- **TypeScript & Rollback:** `src/types/database.ts` types `get_configured_storefront` (`Args: Record<string, never>`); `validate-migrations.mjs` compatibility preserved; rollback revokes RPC `EXECUTE` or fixes forward without ever re-opening `anon` `SELECT` on multi-tenant views.

---

## 4. Files Changed & Git Status

- **Modified:** `docs/api/phase-2f.1.2.1-single-pharmacy-security-implementation-plan.md`
- **Created:** `docs/api/phase-2f.1.2.4-final-implementation-plan-safety-review.md`
- **Git Baseline & Working Tree:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`; `M src/lib/security/rate-limit.ts`, `?? docs/api/`, `?? scripts/test-public-directory-*.mjs`, `?? src/app/api/v1/public/pharmacies/`, `?? src/lib/validation/public.ts`, `?? src/services/public/`.
- **Non-Mutation Confirmation:** Zero source, SQL, migration, test, env, or seed files modified; no commits, pushes, deployments, or production Supabase operations.
