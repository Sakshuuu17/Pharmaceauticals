# Phase 2F.1.2.2 — Independent Security Audit of Single-Pharmacy Storefront Implementation Plan

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Audited Plan:** `docs/api/phase-2f.1.2.1-single-pharmacy-security-implementation-plan.md`  
**Audit Mode:** Strictly Read-Only Independent Audit *(zero source, SQL, migration, test, config, or plan edits)*  
**Date:** December 24, 2026  

---

## 1. Overall Verdict

**Verdict:** **`CONDITIONAL PASS`**

The Phase 2F.1.2.1 plan establishes a strong defense-in-depth design: a parameterless `SECURITY DEFINER` RPC (`get_configured_storefront()`) with `EXECUTE` restricted to `service_role`, server-only `CLIENT_PHARMACY_SLUG` cross-checking, `REVOKE SELECT` on all five multi-tenant `public_*` views from `anon` and `authenticated`, `410 ENDPOINT_RETIRED` for the directory, and a safe non-enumerating rollback strategy. Two `MEDIUM` plan defects (`STR-AUD-01`, `STR-AUD-02`) and one `LOW` hardening/compatibility note (`STR-AUD-03`) must be incorporated when implementing Phase 2F.1.2.

---

## 2. Audit Findings by Area

### A. `SECURITY DEFINER` RPC (`public.get_configured_storefront()`)
- **Ownership & Privileges:** Owned by `postgres` (migration runner). `REVOKE ALL ... FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;` ensures browser/authenticated PostgREST callers cannot invoke the RPC directly.
- **Parameterless & Allowlist:** Zero caller-supplied parameters; reads `platform_settings` (`is_public = false`) and projects explicit allowlisted columns only, returning `NULL`/empty when missing or unpublished and redacting `suspended`/`permanently_closed` rows. Zero dynamic SQL.
- **Finding (`STR-AUD-02`, MEDIUM):** The plan specifies `SET search_path = public`. To eliminate any object-shadowing risk in a `SECURITY DEFINER` function, it should use **`SET search_path = ''`** (empty `search_path`) with every table, enum, and function explicitly schema-qualified (e.g., `public.pharmacies`, `public.platform_settings`, `public.documents`).

### B. Server-Side Identity (`CLIENT_PHARMACY_SLUG`)
- **Verified:** Server-only in `src/lib/env.server.ts` (never `NEXT_PUBLIC_*`), validated against `slugSchema`, fails closed (`503 STOREFRONT_NOT_CONFIGURED`) if absent, malformed, or mismatched against the RPC's returned `slug`, and cannot be overridden by request parameters.

### C. Public SQL Views & Enumeration Paths
- **Verified All `GRANT SELECT` Statements Across 14 Migrations:** Only the 5 `public_*` views, `medicine_categories` (non-tenant catalogue), `medicines` (non-tenant catalogue), and `platform_settings` (`WHERE is_public = true`) grant `SELECT` to `anon`. Setting `is_public = false` on `client_pharmacy_slug` and `public_stock_enabled` leaves **zero** other anonymous pharmacy-enumeration paths.
- **Finding (`STR-AUD-01`, MEDIUM):** Plan Section 7 inaccurately lists `scripts/test-profile-and-concurrency.mjs:382` as an `admin/service-role` consumer of `public_pharmacy_profiles`. Inspection of `scripts/test-profile-and-concurrency.mjs:381-387` proves it actually queries `public_pharmacy_profiles` using **`anonClient`**. Applying Migration `000015` (`REVOKE SELECT ... FROM anon, authenticated`) without updating `scripts/test-profile-and-concurrency.mjs:381` will break that existing integration test.

### D. Migration, Rollback & Endpoint Security
- **Verified Rollback:** Plan correctly avoids re-granting `SELECT` to `anon, authenticated` on the 5 multi-tenant views during rollback (preferring forward-fix or revoking RPC `EXECUTE` to fail closed `503`).
- **Verified Endpoint Security:** Singleton `GET /api/v1/public/storefront` rejects query params (`400 UNSUPPORTED_FILTER`), applies `120 req / 60s` rate limiting before DB calls, enforces `no-store` headers on all responses, and retires `GET /api/v1/public/pharmacies` to `410 ENDPOINT_RETIRED`.
- **Finding (`STR-AUD-03`, LOW):** Ensure Migration `000015` preserves all structural patterns checked by `scripts/validate-migrations.mjs` and note whether `get_configured_storefront()` sits in `public` (PostgREST-callable by `service_role` via `.rpc(...)` with `REVOKE` from `PUBLIC, anon, authenticated`) so TypeScript `Database` types or typed RPC wrappers remain clean under `tsc --noEmit`.

### E. Test Completeness
- Plan covers DB privilege checks (`42501` for `anon`/`authenticated` on all 5 views and RPC), `CLIENT_PHARMACY_SLUG` missing/malformed/mismatch (`503`), singleton `400` param rejection, `404` on unpublished states, `200` neutral notice on `suspended`/`permanently_closed`, controlled image delivery/revocation, and `410` directory retirement. Ensure `scripts/test-profile-and-concurrency.mjs:381` is updated in the same implementation PR (`STR-AUD-01`).

---

## 3. Findings Summary

| ID | Severity | Area | Summary & Required Action During Implementation |
| --- | :---: | --- | --- |
| **`STR-AUD-01`** | **MEDIUM** | View Consumer Compatibility | `scripts/test-profile-and-concurrency.mjs:381` queries `public_pharmacy_profiles` with `anonClient` (not `admin`). Update that assertion to use `admin` (or test via the new storefront RPC/route + assert `anon` denial) when applying Migration `000015`. |
| **`STR-AUD-02`** | **MEDIUM** | `SECURITY DEFINER` Hardening | Change `SET search_path = public` to **`SET search_path = ''`** with fully qualified `public.*` object references in `get_configured_storefront()`. |
| **`STR-AUD-03`** | **LOW** | Migration Validator / Typing | Verify `validate-migrations.mjs` passes and ensure `src/types/database.ts` / RPC typing supports `get_configured_storefront()` cleanly under `tsc --noEmit`. |
| **`STR-AUD-04`** | **INFO** | Catalogue / Settings Grants | Confirmed `medicine_categories`, `medicines`, and `platform_settings (is_public = true)` expose zero tenant/pharmacy enumeration paths. |
