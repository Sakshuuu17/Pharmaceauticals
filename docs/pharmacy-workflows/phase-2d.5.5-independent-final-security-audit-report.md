# Phase 2D.5.5 — Independent Final Security Re-Audit Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Audit Type:** Strictly Read-Only Independent Final Security Re-Audit *(Zero code edits, zero SQL execution, zero test runs)*  
**Date:** December 24, 2026  
**Overall Verdict:** **`CONDITIONAL PASS`**

> **Verdict Basis:** **`REV-AUD-01`** (rate-limit hook + streaming) and **`REV-AUD-02`** (negative-state HTTP integration tests) are verified resolved in local scope with **0 Critical, 0 High, and 0 Medium** defects. One minor **Low** edge-case observation (`RL-AUD-01`) in Upstash pipeline error-item parsing and production-only verification items (live Upstash Redis, production `MalwareScanner` AV, Vercel Edge CDN) result in **`CONDITIONAL PASS`**.

---

## 1. Verification Classification

- **Verified by Source Inspection:**
  - `src/lib/security/client-ip.ts:10-39`: On Vercel (`VERCEL === '1'`), prefers `x-vercel-forwarded-for` (overwritten by Vercel Edge), falling back to `x-real-ip` or `'unknown'`—preventing client-supplied `x-forwarded-for` spoofing in production.
  - `src/lib/security/rate-limit.ts:12-40, 108-215`: Defines `public_document_delivery` (`120` req / `60s`), keys strictly by IP (`auth:public_document_delivery:${clientIp}`), sends atomic `INCR` + `EXPIRE ... NX` + `TTL` pipeline to Upstash REST when configured, falls back to `localDevLimiter` only on localhost/non-production, and fails closed (`503 RATE_LIMITER_UNAVAILABLE`) when unconfigured in production or when `fetch` fails (`!res.ok`).
  - `src/app/api/v1/public/documents/[id]/route.ts:19-67`: Enforces `enforceAuthRateLimit` before UUID parsing or DB queries (preventing existence leaks via `429`/`503`) on `GET`, `HEAD`, and `Range` requests; cancels `asset.stream` on `HEAD` without buffering; streams `asset.stream` on `GET` with `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, and `X-Content-Type-Options: nosniff`.
  - `src/services/pharmacy/document.service.ts:654-724`: Performs all authoritative DB/pharmacy eligibility checks before `admin.storage.from('public_media').download(...)` and returns `blob.stream()` + `blob.size`.
- **Verified by Existing Test Evidence (`docs/pharmacy-workflows/phase-2d.5.4-final-security-hardening-report.md` & `scripts/test-document-integration.mjs:442-502`):**
  - Real local HTTP `GET`, `HEAD`, and `Range: bytes=0-3` requests return `404` with `0` bytes for `expired`, `rejected`, `infected`, and `scan_unavailable` states, while eligible `approved` + `clean` documents continue returning `200`.
- **Production-Only Verification Required:**
  - Live distributed Upstash Redis rate-limit enforcement across multiple Vercel serverless instances (**NOT RUN** locally).
  - Production `MalwareScanner` AV integration and Vercel Edge CDN `no-store` header enforcement.

---

## 2. Streaming & Revocation Guarantee Distinction
- **Subsequent Requests:** Any revocation (`begin_revoke_promoted_document_atomic`) immediately blocks all **subsequent** `GET`, `HEAD`, and `Range` requests (`404`) because `loadControlledPublicDocument` runs a fresh DB eligibility check before opening the Storage stream.
- **In-Flight Streams:** If a revocation commits *after* `loadControlledPublicDocument` has already passed the DB check and started streaming bytes, that already-authorized in-flight response is not terminated mid-stream (risk is bounded by the `2 MiB` `STOREFRONT_IMAGE_MAX_BYTES` limit).

---

## 3. Finding

### `RL-AUD-01` — Upstash Pipeline Per-Command Error Item Falls Back to `count = 0` (**LOW**)
- **Affected File & Lines:** `src/lib/security/rate-limit.ts:141-147`
- **Evidence:**
  ```ts
  const payload = (await res.json()) as Array<{ result?: number }>;
  const count = Number(payload[0]?.result ?? 0);
  ```
- **Risk Scenario:** While HTTP-level Upstash errors (e.g. `401` on bad token) fail closed via `if (!res.ok) throw ...` -> `503`, a Redis command-level error returned inside an HTTP `200` `/pipeline` JSON array (`{ error: "ERR ..." }` with `result === undefined`) would coerce `count` to `0`, evaluating `0 <= limit` (`allowed: true`) instead of failing closed (`503`).
- **Required Correction:** Check `if (!Array.isArray(payload) || payload[0]?.error || typeof payload[0]?.result !== 'number') throw new Error(...)` before computing `allowed`.
- **Runtime Verification Requirement:** Unit test with a mocked `{ error: 'ERR' }` pipeline response and staging verification against live Upstash Redis.

---

## 4. Regression & Scope Assessment
- No weakening of RLS, Storage policies, tenant isolation, revocation, or malware-scanning checks.
- No service-role exposure, no accidental production configuration, and no unrelated modifications.

---

## 5. Recommendation
**Ready for Phase 2D.6** (Phase 2D closure & Git preparation) upon explicit user approval, with `RL-AUD-01` and production infrastructure checks (`UPSTASH_REDIS_REST_URL`/`TOKEN`, `MalwareScanner`, Vercel Edge CDN) tracked for pre-production/Phase 2E hardening.
