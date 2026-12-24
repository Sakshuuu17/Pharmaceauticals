# Phase 2F.1.2.5.5 — Local-Only Demo Seed & End-to-End Verification Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.5.5 — Local-Only Demo Seed & End-to-End Verification  
**Overall Verdict:** **`PASS`**  
**Date:** December 24, 2026  

---

## 1. Demo Seed Safeguards & Execution Method

- **File Created:** `supabase/demo-seed.local.sql` *(outside `supabase/migrations/` and `supabase/seed.sql`, so production migrations and `supabase db reset` never execute it)*.
- **Runtime Guards:**
  1. Aborts immediately unless session GUC `pharmasite.local_demo_seed = 'true'` is explicitly set.
  2. Aborts unless `current_database() = 'postgres'` and `inet_server_addr()` is null or local (`127.0.0.1`, `::1`, or Docker/private local subnet).
  3. Verified: unflagged execution aborted (`GUARD_CHECK_PASS`), and flagged execution succeeded idempotently across two consecutive runs against `supabase_db_pharmasite-local` (`127.0.0.1:55322`).

---

## 2. Exact Local Records & Environment Changes

- **`public.pharmacies` (Fictional Demo Record):**
  - `id`: `dddddddd-1111-4111-8111-aaaaaaaaaaaa`
  - `slug`: `aarogya-pharmacy-demo`
  - `legal_name`: `Aarogya Pharmacy [FICTIONAL LOCAL DEMO ONLY]` *(never exposed publicly)*
  - `display_name`: `Aarogya Pharmacy`
  - `status`: `approved_active`
  - `address_line`: `Shop 12, Demo Market, Gomti Nagar`, `district`: `Lucknow`, `city`: `Lucknow`, `pincode`: `226010`
  - `public_phone`: `0000000000`, `public_email`: `demo@example.invalid`, `operating_hours`: `{"daily": "9 AM–9 PM"}`
  - Zero fabricated licences (`pharmacy_licences`), zero pharmacist registrations (`pharmacy_pharmacist_assignments`), zero stock records, zero pharmacist photos.
- **`public.platform_settings`:** Updated `client_pharmacy_slug = '"aarogya-pharmacy-demo"'::jsonb` and `public_stock_enabled = 'false'::jsonb` locally only.
- **Local Environment (`.env.local`, gitignored):** Configured local Supabase `127.0.0.1:55321` URL/keys and `CLIENT_PHARMACY_SLUG=aarogya-pharmacy-demo`. `.env.example` and Vercel remain untouched.

---

## 3. End-to-End, Security & Quality-Gate Results (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| **Live Aarogya Pharmacy E2E (`next start -p 3098` + `127.0.0.1:55321`)** | **PASS** (`200` `aarogya-pharmacy-demo`, `no-store`, `stockEnabled: false`, `licences: []`, `pharmacists: []`, zero `id`/`legalName`; `?slug=other` -> `400`; `/api/v1/public/pharmacies` -> `410`) |
| **Unit & Guard Suite (`7` files)** | **PASS** (`26/26`) |
| **Storefront Integration (`test-public-storefront-integration.mjs`)** | **PASS** (`1/1` — RPC, mismatch `503`, `suspended` redaction, `draft` `404`, image delivery/revocation, `?slug` `400`, `429` rate limit) |
| **Directory Retirement Integration (`test-public-directory-integration.mjs`)** | **PASS** (`1/1` — `410 ENDPOINT_RETIRED`, `405` on `POST`, `429`) |
| **Profile & Concurrency Integration (`test-profile-and-concurrency.mjs`)** | **PASS** (`1/1` — `anonClient` `42501` denial on `public_pharmacy_profiles`) |
| **pgTAP Database Suite (`supabase test db`)** | **PASS** (`44/44` — self-contained reset added for test 41) |
| **Storage HTTP API (`test-storage-http-api.mjs`)** | **PASS** (`6/6`) |
| **Stock Concurrency (`test-stock-concurrency.mjs`)** | **PASS** (`2/2` concurrent, `1` current snapshot invariant) |
| **Migration Validator (`node scripts/validate-migrations.mjs`)** | **PASS** (`15` migrations, `20/20` RLS tables) |
| **`npm run format:check`, `npm run lint`, `npm run typecheck`, `npx next build --webpack`** | **PASS** (`0`) |

---

## 4. Security Review & Production Blockers

- **Security Review:** `get_configured_storefront()` (`SECURITY DEFINER SET search_path = ''`, `service_role` `EXECUTE` only), server-only `CLIENT_PHARMACY_SLUG`, singleton `/api/v1/public/storefront`, retired `410` directory, revoked `anon`/`authenticated` `SELECT` on all 5 `public_*` views, `no-store` caching, and `public_media` revocation controls are all verified end-to-end.
- **Remaining Production Blockers:**
  1. Real commissioning client pharmacy legal entity, verified licences, and `CLIENT_PHARMACY_SLUG` value for production (never use `aarogya-pharmacy-demo` in production).
  2. Live Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`), Vercel Edge deployment, and production Supabase migration rollout (`000001`–`000015`).
  3. DPDP / `OQ-03` legal sign-off before enabling pharmacist photos or public stock.
