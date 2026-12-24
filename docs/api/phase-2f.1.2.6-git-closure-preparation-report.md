# Phase 2F.1.2.6 — Documentation Reconciliation & Git Closure Preparation Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Last Approved HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e` (`docs(database): close Phase 2E database verification`)  
**Phase:** 2F.1.2.6 — Documentation Reconciliation & Git Closure Preparation *(No staging, commits, pushes, or deployments)*  
**Recommendation:** **`READY FOR GIT APPROVAL`**  
**Date:** December 24, 2026  

---

## 1. Documentation Reconciliation Results

Reconciled active API documentation without deleting historical reports:
- **Reconciled:** `docs/api/api-endpoint-inventory.md`, `docs/api/frontend-backend-integration-contract.md`, `docs/api/api-authorization-matrix.md`, `docs/api/api-security-and-tenant-isolation.md`, `docs/api/api-testing-matrix.md`.
- **Marked Superseded (Preserved):** Added non-destructive historical notices to `docs/api/phase-2f.1.0-public-api-implementation-plan.md` and `docs/api/phase-2f.1.1-public-directory-implementation-report.md`.
- **Consistent Scope Confirmed:** Single configured public pharmacy (`GET /api/v1/public/storefront`, `POST` `405 METHOD_NOT_ALLOWED`), internal multi-tenant DB retained, public stock disabled (`stockEnabled: false`), pharmacist photos deferred (`FND-2F0-01` + DPDP), local-only fictional `Aarogya Pharmacy` (`aarogya-pharmacy-demo`), no e-commerce/checkout/payments/prescription processing, and retired directory (`GET /api/v1/public/pharmacies` -> `410 ENDPOINT_RETIRED`).

---

## 2. Security, Migration & Demo-Seed Safety Confirmation

- **Migrations:** Exactly **15** migrations (`20261224000001`–`000015`); `000015` revokes `anon`/`authenticated` `SELECT` on all 5 `public_*` views, inserts neutral `null`/`false` `platform_settings`, and defines `public.get_configured_storefront()` (`SECURITY DEFINER SET search_path = ''`, `service_role` `EXECUTE` only).
- **Local Demo Seed:** `supabase/demo-seed.local.sql` sits outside `supabase/migrations/` and `supabase/seed.sql`, requires `pharmasite.local_demo_seed = 'true'` + local host/DB, and cannot run during `supabase db push` or `supabase db reset`.
- **Secrets & Isolation:** `.env.local` is gitignored; `.env.example` contains empty `CLIENT_PHARMACY_SLUG=`; zero secrets, zero production Supabase modifications, zero new npm dependencies.

---

## 3. Regression Test Matrix (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| Unit & Guard Suite (`7` files) | **PASS** (`26/26`) |
| `scripts/test-public-storefront-integration.mjs` | **PASS** (`1/1`) |
| `scripts/test-public-directory-integration.mjs` | **PASS** (`1/1`) |
| `scripts/test-profile-and-concurrency.mjs` | **PASS** (`1/1`) |
| `supabase test db` (`01_rls_and_integrity_tests.sql`) | **PASS** (`44/44`) |
| `scripts/test-storage-http-api.mjs` & `test-stock-concurrency.mjs` | **PASS** (`6/6` Storage, `2/2` Stock) |
| `node scripts/validate-migrations.mjs` | **PASS** (`15` migrations, `20/20` RLS tables) |
| `npm run format:check`, `npm run lint`, `npm run typecheck`, `npx next build --webpack` | **PASS** (`0`) |

---

## 4. Proposed Git Commit Manifest *(Do Not Stage Without Approval)*

| File / Path | Status | Reason for Inclusion / Exclusion | Proposed Commit |
| :--- | :---: | :--- | :--- |
| `supabase/migrations/20261224000015_single_pharmacy_storefront_rpc.sql` | Untracked | Include: revokes 5 public views, adds neutral settings, creates hardened RPC | **Commit 1:** `feat(database): restrict public views and add configured storefront RPC` |
| `supabase/tests/01_rls_and_integrity_tests.sql` | Modified | Include: 11 pgTAP privilege & RPC isolation assertions (`44/44`) | **Commit 1** |
| `.env.example` | Modified | Include: documents `CLIENT_PHARMACY_SLUG=` placeholder | **Commit 2:** `feat(storefront): implement single-pharmacy storefront API and retire directory` |
| `src/types/database.ts` | Modified | Include: `get_configured_storefront` RPC TypeScript types | **Commit 2** |
| `src/lib/env.server.ts` | Modified | Include: server-only `CLIENT_PHARMACY_SLUG` & `getClientPharmacySlug()` | **Commit 2** |
| `src/lib/security/rate-limit.ts` | Modified | Include: `public_directory` (`60/60s`) & `public_storefront` (`120/60s`) | **Commit 2** |
| `src/services/public/storefront.service.ts` | Untracked | Include: singleton storefront service & allowlist mapper | **Commit 2** |
| `src/app/api/v1/public/storefront/route.ts` | Untracked | Include: `GET` (`200`/`400`/`404`/`503`) & `POST` (`405 METHOD_NOT_ALLOWED`) | **Commit 2** |
| `src/app/api/v1/public/pharmacies/route.ts` | Untracked | Include: retired directory endpoint (`410 ENDPOINT_RETIRED`) | **Commit 2** |
| `scripts/test-profile-and-concurrency.mjs` | Modified | Include: verifies `anonClient` `42501` denial on `public_pharmacy_profiles` | **Commit 3:** `test(storefront): add unit, integration, and isolation tests` |
| `scripts/test-storefront-config-unit.mjs` | Untracked | Include: `getClientPharmacySlug()` & `server-only` unit tests | **Commit 3** |
| `scripts/test-public-storefront-unit.mjs` | Untracked | Include: storefront service & route unit tests | **Commit 3** |
| `scripts/test-public-storefront-integration.mjs` | Untracked | Include: live storefront, 3-state JSONB restore, & `POST` `405`/DB-scan tests | **Commit 3** |
| `scripts/test-public-directory-unit.mjs` | Untracked | Include: retired directory `410` unit tests | **Commit 3** |
| `scripts/test-public-directory-integration.mjs` | Untracked | Include: retired directory `410`/`405`/`429` integration test | **Commit 3** |
| `docs/api/` (`31` files incl. this report) | Untracked | Include: reconciled Phase 2F.0–2F.1.2.6 architecture, contracts, & audits | **Commit 4:** `docs(api): document and reconcile single-pharmacy storefront phase` |
| `supabase/demo-seed.local.sql` | Untracked | Include (dev tooling only; **excluded** from migrations/prod deploy workflows) | **Commit 5:** `chore(dev): add guarded local-only Aarogya Pharmacy demo seed` |
| `src/lib/validation/public.ts` | Untracked | **Exclude / Remove:** unused Phase 2F.1.1 directory query schema | Exclude (remove before commit if approved) |
| `AGENTS.md` | Untracked | **Exclude / Separate:** Next.js-generated local workspace file | Exclude from Phase 2F commits |

---

## 5. Current Git Status, HEAD & Outstanding Blockers

- **Branch / HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`.
- **Outstanding Production Blockers:** (1) Real commissioning client pharmacy legal entity & `CLIENT_PHARMACY_SLUG`; (2) Live Upstash Redis, Vercel Edge, and production Supabase migration rollout; (3) DPDP/`OQ-03` legal sign-off before enabling pharmacist photos or public stock.
- **Recommendation:** **`READY FOR GIT APPROVAL`** *(awaiting explicit user approval to stage, clean up `src/lib/validation/public.ts`, and commit)*.
