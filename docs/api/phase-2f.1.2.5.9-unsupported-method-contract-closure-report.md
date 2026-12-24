# Phase 2F.1.2.5.9 — Unsupported HTTP Method Security Contract Closure Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Committed HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`  
**Phase:** 2F.1.2.5.9 — Unsupported HTTP Method Security Contract Closure  
**Overall Verdict:** **`PASS`**  
**Date:** December 24, 2026  

---

## 1. Exact Changed Files

- **Modified:**
  - `src/app/api/v1/public/storefront/route.ts` — Added explicit `export async function POST()` handler.
  - `scripts/test-public-storefront-integration.mjs` — Updated `POST /api/v1/public/storefront` assertions for full JSON contract, headers, DB non-access, and subsequent `GET` verification.
- **Created:**
  - `docs/api/phase-2f.1.2.5.9-unsupported-method-contract-closure-report.md` *(this report)*.

---

## 2. Before / After HTTP Responses (`POST /api/v1/public/storefront`)

- **Before:** Next.js App Router returned its built-in empty `405 Method Not Allowed` with `""` body and without `Cache-Control: no-store`, `Allow: GET`, `X-Request-Id`, or `{ error: { code, message } }`.
- **After:** Explicit `POST` handler uses `errorResponse(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.')` from `@/lib/http/errors`, returning:
  - Status: `405`
  - Body: `{ "error": { "code": "METHOD_NOT_ALLOWED", "message": "Method not allowed." } }`
  - Headers: `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `Allow: GET`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-Request-Id`
  - Request body is never parsed; Supabase is never imported or called; `GET` behavior is unchanged.

---

## 3. Security Assertions & DB Non-Access Evidence

- Verified `POST /api/v1/public/storefront` with `{ slug: "other-tenant-..." }` returns `405`, `error.code === 'METHOD_NOT_ALLOWED'`, `no-store` + `Allow: GET` + `X-Request-Id` + security headers, zero tenant slug leakage, and `afterPostStats === beforePostStats` via PostgreSQL `pg_stat_clear_snapshot()` + `pg_stat_get_numscans` / tuple mutation counters on `public.pharmacies` and `public.platform_settings`.
- Confirmed `GET /api/v1/public/storefront` continues returning `200` with the configured pharmacy immediately after `POST` rejection.

---

## 4. Full Regression & Restoration Results (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| **Storefront Integration (`3` initial states: `null`, `false`, `aarogya-pharmacy-demo`)** | **PASS** (`3/3`, `RESTORE_FROM_NULL=null:true`, `RESTORE_FROM_FALSE=boolean:false`, `RESTORE_FROM_DEMO=string:"aarogya-pharmacy-demo"`) |
| **Live Demo Usability After All Tests** | **PASS** (`DEMO_USABLE_AFTER_ALL_TESTS=PASS`) |
| **Directory Retirement (`1/1`) & Profile/Concurrency (`1/1`)** | **PASS** (`1/1`, `1/1`) |
| **Unit & Guard Suite (`7` files)** | **PASS** (`26/26`) |
| **pgTAP (`supabase test db`)** | **PASS** (`44/44`) |
| **Storage HTTP (`6/6`) & Stock Concurrency (`2/2`)** | **PASS** (`6/6`, `2/2`) |
| **Migration Validator, Format, Lint, Typecheck, Production Build** | **PASS** (`0`, `15` migrations, `20/20` RLS) |

---

## 5. Git Status & Non-Mutation Confirmation

- **Branch / HEAD:** `main` at `c04a93591055914f9e6f73ef21227b86acd6d86e`
- **Non-Mutation Confirmation:** Zero schema, migration, RPC, RLS, `.env*`, `supabase/demo-seed.local.sql`, or unrelated source changes; zero commits, pushes, deployments, or production Supabase operations.
