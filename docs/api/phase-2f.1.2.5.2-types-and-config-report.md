# Phase 2F.1.2.5.2 — TypeScript Types & Server-Only Configuration Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Baseline HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.5.2 — TypeScript Database Types & Server-Only Configuration  
**Overall Verdict:** **`PASS`**  
**Date:** December 24, 2026  

---

## 1. Exact Files Changed

- **Modified:**
  - `src/types/database.ts` — Added `get_configured_storefront` under `Database['public']['Functions']`.
  - `src/lib/env.server.ts` — Added optional `CLIENT_PHARMACY_SLUG` to `serverEnvSchema` and implemented `getClientPharmacySlug()`.
  - `.env.example` — Documented `CLIENT_PHARMACY_SLUG=` (empty placeholder; no fictional or production default).
- **Created:**
  - `scripts/test-storefront-config-unit.mjs` — Focused unit tests for `getClientPharmacySlug()`, `server-only` protection, `getPublicEnv()` isolation, and `getServerEnv()` regressions.
  - `docs/api/phase-2f.1.2.5.2-types-and-config-report.md` *(this report)*.

---

## 2. RPC Type Definition (`src/types/database.ts`)

`Database['public']['Functions']['get_configured_storefront']`:
- `Args: Record<string, never>` (parameterless RPC).
- `Returns`: strongly typed array matching every output column and nullability of `public.get_configured_storefront()` (`slug`, `display_name`, `pharmacy_type`, `status`, `address_line`, `district`, `city`, `pincode`, `public_phone`, `public_email`, `operating_hours`, `description`, `storefront_image_doc_id`, `last_stock_published_at`, `licences`, `pharmacists`, `stock_enabled`) with zero `any` types.

---

## 3. Server-Only Configuration Behavior (`src/lib/env.server.ts`)

- Protected by `import 'server-only';` so client bundles cannot import it.
- `getClientPharmacySlug()` trims `process.env.CLIENT_PHARMACY_SLUG`, validates against `slugSchema` (`3..100` chars, `^[a-z0-9]+(?:-[a-z0-9]+)*$`), and fails closed with `ApiError(503, 'STOREFRONT_NOT_CONFIGURED', 'Storefront configuration is unavailable.')` when missing, empty, or malformed.
- `getPublicEnv()` (`src/lib/env.ts`) never reads or exposes `CLIENT_PHARMACY_SLUG`.
- `getServerEnv()` keeps `CLIENT_PHARMACY_SLUG` optional so existing non-storefront server routes remain unaffected when it is unset.

---

## 4. Verification Results (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| `node --import ./scripts/register-test-hooks.mjs --test scripts/test-storefront-config-unit.mjs scripts/test-public-directory-unit.mjs scripts/test-auth-unit.mjs scripts/test-document-unit.mjs scripts/test-guards.mjs scripts/test-onboarding-unit.mjs` | **PASS** (`26/26` — `2` new config tests + `24` existing) |
| `npm run format:check` | **PASS** (`0`) |
| `npm run lint` | **PASS** (`0`) |
| `npm run typecheck` (`tsc --noEmit`) | **PASS** (`0`) |

---

## 5. Remaining Risks & Non-Mutation Confirmation

- **Remaining Risks:** Storefront service/route (`GET /api/v1/public/storefront`), directory retirement (`410`), and local demo seed remain unimplemented pending separate approval.
- **Non-Mutation Confirmation:** Zero SQL/migration changes, zero API route or frontend changes, zero demo seed creation/execution, and zero commits, pushes, deployments, or production Supabase operations.
