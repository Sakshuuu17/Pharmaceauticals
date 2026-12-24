# Phase 2D.5.7 — Independent Rate Limiter Verification Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Audit Type:** Strictly Read-Only Independent Verification *(Zero code edits, zero SQL/test execution)*  
**Date:** December 24, 2026  
**Overall Verdict:** **`CONDITIONAL PASS`**

> **Verdict Basis:** **`RL-AUD-01` is RESOLVED.** All missing, malformed, or ambiguous Upstash `/pipeline` responses fail closed (`503 RATE_LIMITER_UNAVAILABLE`) in `src/lib/security/rate-limit.ts` and can never produce `allowed: true`. **0 Critical, 0 High, and 0 Medium** defects remain. A **`CONDITIONAL PASS`** verdict is assigned because live distributed Upstash Redis runtime verification is production/staging-only and two minor unit-test permutations (`TTL` command error item and invalid `EXPIRE` value, both verified by source inspection) do not have dedicated assertions in `scripts/test-auth-unit.mjs`.

---

## 1. Source Inspection Evidence (`src/lib/security/rate-limit.ts`, `client-ip.ts`, `route.ts`)

| Requirement | Source Location | Verification |
| --- | --- | --- |
| HTTP non-2xx handling | `rate-limit.ts:136-138` | `if (!res.ok) throw ...` -> `503 RATE_LIMITER_UNAVAILABLE` |
| Malformed JSON handling | `rate-limit.ts:140`, `222-229` | `await res.json()` throws -> caught -> `503` |
| Missing/short pipeline array | `rate-limit.ts:141-143` | `!Array.isArray(payload) || payload.length < 3` -> `503` |
| `INCR`/`EXPIRE`/`TTL` command errors | `rate-limit.ts:145-154` | Loop `i = 0..2` rejects missing/non-object items or `item.error != null` -> `503` |
| Missing/invalid `INCR` result | `rate-limit.ts:160-166` | Requires `typeof === 'number' && Number.isInteger && >= 1`; never coerces to `0` |
| Invalid `EXPIRE` result | `rate-limit.ts:168-173` | Requires `expireResult === 0 || expireResult === 1` -> else `503` |
| Invalid `TTL` result | `rate-limit.ts:175-181` | Requires `typeof === 'number' && Number.isInteger && >= 1` -> else `503` |
| Network failures | `rate-limit.ts:125`, `222-229` | `fetchImpl` rejection caught -> `503` |
| Production fail-closed & no in-memory fallback | `rate-limit.ts:193-219` | `isLocalDevelopmentOrigin()` false in prod; missing Upstash -> `activeBackend = null` -> `503` |
| Policy & IP-only key | `rate-limit.ts:36`, `209` | `120` req / `60s`, key `auth:public_document_delivery:${clientIp}` |
| Vercel IP spoofing protection | `client-ip.ts:10-27` | Prefers `x-vercel-forwarded-for` when `VERCEL === '1'` |
| Pre-lookup enforcement (`GET`/`HEAD`/Range) | `route.ts:24-32` | Rate limit runs before UUID parsing (`line 34`) and DB lookup (`line 42`); `null` body on `429`/`503` |

---

## 2. Test Coverage Mapping (`scripts/test-auth-unit.mjs:118-265`)

- **Explicitly Tested (`scripts/test-auth-unit.mjs`):**
  - Valid `INCR` + `EXPIRE` + `TTL` pipeline (`lines 130-145`)
  - Over-limit rejection (`121 > 120` -> `429 RATE_LIMITED`, `lines 147-163`)
  - HTTP `200` with `INCR` error (`lines 167-177`)
  - HTTP `200` with `EXPIRE` error (`lines 179-189`)
  - Missing pipeline array (`[]`, `lines 191-194`)
  - Missing `INCR` result (`{}`, `lines 196-203`)
  - Malformed JSON (`lines 205-208`)
  - Invalid result type (`'1'`, `lines 210-217`)
  - Invalid `TTL` (`-1`, `lines 219-226`)
  - HTTP `500` (`lines 228-231`)
  - Network failure (`ECONNREFUSED`, `lines 233-238`)
  - Production fail-closed when unconfigured (`lines 92-104`)
- **Verified by Source Inspection Only (Not Separate Unit Assertions):**
  - HTTP `200` with `TTL` command error (`rate-limit.ts:145-154`).
  - Invalid `EXPIRE` result (`rate-limit.ts:168-173`).

---

## 3. Remaining Runtime Limitations
- **Live Distributed Upstash Redis:** Not executed locally (no live Upstash Redis credentials in local environment). Multi-instance Vercel serverless enforcement requires staging/production verification with `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` configured.

---

## 4. `RL-AUD-01` Status & Recommended Next Step
- **`RL-AUD-01` Status:** **RESOLVED.**
- **Recommended Next Step:** **Ready for Phase 2D.6** (Phase 2D closure & Git preparation) upon explicit user approval.
