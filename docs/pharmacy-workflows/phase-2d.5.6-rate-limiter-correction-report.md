# Phase 2D.5.6 — Rate Limiter Fail-Closed Correction Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Phase:** 2D.5.6 — Rate Limiter Fail-Closed Correction (`RL-AUD-01`)  
**Date:** December 24, 2026  
**Overall Verdict:** **`PASS`** (Local Unit & Integration Verification; live Upstash Redis remains a production-only check)

---

## 1. Original Finding & Root Cause
- **Finding (`RL-AUD-01`, Low):** In `src/lib/security/rate-limit.ts`, `createUpstashRestRateLimiter` parsed `payload[0]?.result ?? 0` without checking per-command `error` fields, array length, or integer types. A Redis command error inside an HTTP `200` `/pipeline` response could coerce `count` to `0`, evaluating `0 <= limit` (`allowed: true`) instead of failing closed (`503 RATE_LIMITER_UNAVAILABLE`).

---

## 2. Code Correction (`src/lib/security/rate-limit.ts`)
- Updated `createUpstashRestRateLimiter(fetchImpl = fetch)` to strictly validate every `/pipeline` response before allowing a request:
  1. HTTP non-2xx responses throw (`503`).
  2. Malformed JSON throws (`503`).
  3. Missing or short pipeline arrays (`!Array.isArray(payload) || payload.length < 3`) throw (`503`).
  4. Any item with `error !== undefined && item.error !== null` throws (`503`).
  5. `INCR` result must be an integer `>= 1`; `EXPIRE` result must be `0` or `1`; `TTL` result must be an integer `>= 1` (never coercing missing values to `0`).
- Preserved `public_document_delivery` (`120 req / 60s`), IP-only key (`auth:public_document_delivery:${clientIp}`), and fail-closed `503` in production when Upstash credentials are absent.

---

## 3. New Test Coverage (`scripts/test-auth-unit.mjs`)
Added deterministic unit tests covering:
- Valid `INCR` + `EXPIRE` + `TTL` pipeline (`1 <= 120` allowed; `121 > 120` rejected with `429 RATE_LIMITED`).
- All 9 failure/ambiguous modes failing closed with `503 RATE_LIMITER_UNAVAILABLE`:
  1. HTTP `200` with `INCR` command error
  2. HTTP `200` with `EXPIRE` command error
  3. Missing pipeline result (`[]`)
  4. Missing `INCR` result (`{}`)
  5. Malformed JSON
  6. Invalid result types (`'1'`)
  7. Invalid TTL (`-1`)
  8. HTTP `500`
  9. Network failure (`ECONNREFUSED`)

---

## 4. Regression Test Results (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| `npm run format:check && npm run lint && npm run typecheck` | **PASS** (`0`) |
| `node scripts/validate-migrations.mjs` | **PASS** (`14` migrations, `20/20` RLS tables) |
| Unit & guard suites (`test-auth-unit.mjs`, `test-document-unit.mjs`, `test-guards.mjs`, `test-onboarding-unit.mjs`) | **PASS** (`18/18`) |
| `npx next build --webpack` | **PASS** (`0`) |
| Secret scan (`grep -rnE`) | **PASS** (`NO_SECRETS_FOUND`) |
| `node scripts/test-storage-http-api.mjs` | **PASS** (`6/6`) |
| `node --test scripts/test-document-integration.mjs` | **PASS** (`1/1`) |

---

## 5. Remaining Distributed Redis Runtime Limitations
- Live Upstash Redis REST calls across multiple Vercel serverless instances were **not executed** locally because no live Upstash Redis credentials exist in the local environment.

---

## 6. Files Modified & Git Status
- **Modified:** `src/lib/security/rate-limit.ts`, `scripts/test-auth-unit.mjs`
- **Created:** `docs/pharmacy-workflows/phase-2d.5.6-rate-limiter-correction-report.md`
- **Git Status:** Branch `main`, `HEAD` at `f836a8d`; all Phase 2D work remains local and uncommitted (**no commits, pushes, deployments, or production Supabase access**).
