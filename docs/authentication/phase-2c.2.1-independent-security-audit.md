# Phase 2C.2.1 — Independent Security Audit & Verification Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f43bc50`)  
**Audit Type:** Strictly Read-Only Independent Audit *(Zero source-code modifications; zero SQL changes; zero production Supabase access; zero commits/pushes)*  
**Date:** December 24, 2026  

---

## 1. Executive Verdict

**Verdict: `PASS`**

Phase 2C.2 resolves the security findings raised in Phase 2C.1.1 (`AUTH-AUD-01` through `AUTH-AUD-06`) for the local authentication and password recovery scope, with **0 Critical, 0 High, and 0 Medium** unresolved application defects. Two Low findings (`AUTH-AUD-05b`, `AUTH-AUD-07`) and one Informational note (`AUTH-AUD-08`) are recorded for Phase 2C.3 / pre-production hardening, alongside external production blockers (Upstash Redis + Vercel WAF, production SMTP, mandatory TOTP MFA).

---

## 2. Scope & Limitations
- **Inspected:** Git baseline (`git status`, `git diff --stat`), `src/app/api/v1/auth/{register,login,logout,forgot-password,reset-password}/route.ts`, `src/app/auth/callback/route.ts`, `src/app/(auth)/{forgot-password,reset-password}/page.tsx`, `src/components/auth/{forgot-password-form,reset-password-form,login-form}.tsx`, `src/lib/security/{rate-limit,client-ip,redirect}.ts`, `src/services/audit/audit.service.ts`, `src/lib/validation/auth.ts`, `scripts/register-test-hooks.mjs`, and `scripts/test-auth-{unit,integration}.mjs`.
- **Executed Independently:** `npm run format:check`, `npm run lint`, `npm run typecheck`, `node --import ./scripts/register-test-hooks.mjs --test scripts/test-auth-unit.mjs`, `node --test scripts/test-auth-integration.mjs` (against `next start -p 3099` + local Supabase `55321` + Mailpit `55324`), `supabase test db`, `npx next build --webpack`, and secret scan.
- **Limitations:** Production Vercel edge headers (`x-vercel-forwarded-for`), production Upstash Redis, and production SMTP deliverability cannot be runtime-verified locally.

---

## 3. Repository Baseline
- **Branch:** `main` at `f43bc5055ca39e54dbfadab4cbb7a4068d8d0162`.
- **Tracked Modified Files (3):** `src/lib/auth/guards.ts`, `src/lib/supabase/server.ts`, `src/types/database.ts`.
- **Untracked Phase 2C Directories/Files:** `docs/authentication/`, `scripts/{register-test-hooks,test-auth-unit,test-auth-integration}.mjs`, `src/proxy.ts`, `src/app/(auth)/*`, `src/app/api/v1/*`, `src/app/auth/*`, `src/components/auth/*`, `src/lib/{http,security,validation/auth.ts}`, `src/services/{audit,auth}`.
- **Local Isolation:** Local Supabase runs on `127.0.0.1:55321` (`pharmasite-local`); Mailpit runs on `127.0.0.1:55324`. Zero production credentials or `.env` files exist in the repository.

---

## 4. Recovery-Flow Audit
- **Account Enumeration Prevention:** `POST /api/v1/auth/forgot-password` (`forgot-password/route.ts:52-55`) always returns generic `200` regardless of whether the email is registered.
- **Callback & Redirect Hardening:** `src/app/auth/callback/route.ts:25-28` forces `type === 'recovery'` to redirect to `'/reset-password'`, overriding arbitrary `next` parameters (including external URLs). Invalid, missing, or reused tokens redirect to `/login?error=auth_callback_failed` without exposing tokens or internal errors.
- **Password Update & Session Revocation:** `POST /api/v1/auth/reset-password` (`reset-password/route.ts:18, 29-35, 49-60`) requires `requireAuthenticatedUser()` (validating `auth.getUser()` and `user_profiles.status === 'active'`), enforces `resetPasswordSchema` (≥10 chars + confirmation match), logs `auth.password_reset` (`strict: true`), and revokes all active sessions via `supabase.auth.signOut({ scope: 'global' })`.
- **Reset Page Server Guard:** `src/app/(auth)/reset-password/page.tsx:13-41` verifies `getAuthenticatedUser()` server-side before rendering `<ResetPasswordForm />`.

---

## 5. Authentication Findings
- **`AUTH-AUD-01` Re-Audit:** Confirmed resolved in `src/app/api/v1/auth/login/route.ts:44-63`. Both wrong password and unconfirmed email return identical `401 INVALID_CREDENTIALS` (`"Invalid email or password."`), while internal `summary.reason` is recorded server-side in `audit_logs`. Verified at runtime against an explicitly unconfirmed user in `scripts/test-auth-integration.mjs` Test 1.

---

## 6. Audit Logging Findings
- **`AUTH-AUD-02` Re-Audit:** Confirmed resolved in `src/services/audit/audit.service.ts:81-134`. `recordAuditEvent()` destructures `{ error }` from `admin.from('audit_logs').insert(...)`, logs a non-sensitive error code on failure, returns `{ ok: false, errorCode }`, and throws `500 AUDIT_LOG_FAILED` when `strict: true`. Verified in `scripts/test-auth-unit.mjs` Test 6 and `scripts/test-auth-integration.mjs` Test 4.
- **`AUTH-AUD-07` (LOW) — Ordering of `updateUser` vs `strict` Audit Insert:**
  - **Affected File:** `src/app/api/v1/auth/reset-password/route.ts:39-60`
  - **Description:** `supabase.auth.updateUser({ password })` executes before `recordAuditEvent(..., { strict: true })` and `signOut({ scope: 'global' })`. If `audit_logs` insertion fails, the endpoint returns `500 AUDIT_LOG_FAILED` (failing closed), but the password was already updated in `auth.users` and `signOut` was skipped.
  - **Impact:** Low — only occurs if `SUPABASE_SERVICE_ROLE_KEY` or `audit_logs` fails during a reset.
  - **Required Remediation:** Call `signOut({ scope: 'global' })` in a `finally` block or record a pre-mutation intent / handle cleanup before returning `500` (Phase 2C.3 / 2H).
  - **Blocks Phase 2C.3?** No. **Blocks Production?** No (monitored).

---

## 7. Rate-Limiting Findings
- **`AUTH-AUD-04` Re-Audit:** Confirmed addressed for local application layer in `src/lib/security/rate-limit.ts` and wired into `register`, `login`, `forgot-password`, and `reset-password` routes (`limit`: 5/hr, 10/15m, 3/hr, 5/hr). Fails closed (`503 RATE_LIMITER_UNAVAILABLE`) when no backend is available outside local development or on backend error (verified in `scripts/test-auth-unit.mjs` Test 4).
- **`AUTH-AUD-08` (INFORMATIONAL) — `isLocalDevelopmentOrigin()` Fallback Guard:**
  - **Affected File:** `src/lib/security/rate-limit.ts:91-98`
  - **Description:** `isLocalDevelopmentOrigin()` allows `localDevLimiter` if `NEXT_PUBLIC_SITE_URL` starts with `http://localhost` or `http://127.0.0.1` even when `NODE_ENV === 'production'`. Adding an explicit `process.env.VERCEL_ENV !== 'production'` guard in Phase 2C.3/2H prevents accidental fallback in misconfigured deployments.
  - **Blocks Phase 2C.3?** No. **Blocks Production?** No (provided Upstash Redis is wired and `NEXT_PUBLIC_SITE_URL` is `https://`).

---

## 8. Trusted IP Findings
- **`AUTH-AUD-06` Re-Audit:** Confirmed addressed in `src/lib/security/client-ip.ts:11-38`. When `VERCEL === '1'`, `getTrustedClientIp()` prefers `x-vercel-forwarded-for` then `x-real-ip` and returns `'unknown'` rather than trusting arbitrary `x-forwarded-for` headers. Verified in `scripts/test-auth-unit.mjs` Test 3.

---

## 9. Authorization & RLS Findings
- **Verified Intact:**
  - `auth.getUser()` remains the server identity source (`session.service.ts`, `proxy.ts`, `guards.ts`).
  - Phase 2B database enums (`global_role`: `super_admin | support_reviewer`; `pharmacy_member_role`: `owner | admin | staff`) and all 33 pgTAP RLS assertions pass unchanged.
  - Disabled `user_profiles` accounts are blocked on both login and `reset-password` (`requireAuthenticatedUser()`).
  - `anon` inserts into `audit_logs` are rejected (`scripts/test-auth-integration.mjs` Test 4).

---

## 10. Test-Quality Findings
- **`AUTH-AUD-05` Re-Audit:** Substantially resolved (`6/6` unit tests + `5/5` Mailpit/server integration suites passing).
- **`AUTH-AUD-05b` (LOW) — Direct Unit/Integration Tests for `guards.ts` Role/Tenant Helpers Pending Phase 2C.3:**
  - **Affected Files:** `src/lib/auth/guards.ts:59-117`, `src/services/auth/session.service.ts:90-128`
  - **Description:** `requireAuthenticatedUser` is exercised at runtime by `POST /api/v1/auth/reset-password`, but `requireGlobalRole`, `requireAnyGlobalRole`, and `requirePharmacyMembership` are not yet exercised by automated tests until `/pharmacy` and `/admin` protected routes are wired in Phase 2C.3.
  - **Required Remediation:** Add direct tests for `requireGlobalRole`, `requireAnyGlobalRole` (`support_reviewer` vs `super_admin`), and `requirePharmacyMembership` (tenant isolation) in Phase 2C.3.
  - **Blocks Phase 2C.3?** No (Phase 2C.3 implements those routes).

---

## 11. Build & Quality Verification (Executed During Audit)

| Check | Command | Exit Code | Result |
| :--- | :--- | :---: | :--- |
| Format Check | `npm run format:check` | `0` | **PASS** |
| Lint | `npm run lint` | `0` | **PASS** |
| Typecheck | `npm run typecheck` | `0` | **PASS** |
| Unit Tests | `node --import ./scripts/register-test-hooks.mjs --test scripts/test-auth-unit.mjs` | `0` | **PASS** (`6/6` tests) |
| Integration Tests | `node --test scripts/test-auth-integration.mjs` (`next start -p 3099` + local Supabase + Mailpit) | `0` | **PASS** (`5/5` suites) |
| Phase 2B pgTAP | `supabase test db` | `0` | **PASS** (`33/33` assertions) |
| Secret Scan | `grep -rnE` across `src/`, `scripts/`, `docs/`, `.env.example` | `0` | **PASS** (`0` secrets) |
| Production Build | `npx next build --webpack` | `0` | **PASS** (Turbopack default hits sandbox `EPERM 127.0.0.1`) |

---

## 12. Previous Finding Resolution Matrix

| Finding ID | Previous Severity | Status | Evidence |
| :--- | :--- | :--- | :--- |
| `AUTH-AUD-01` | Medium | **RESOLVED** | `login/route.ts:44-63`; integration Test 1 (`401 INVALID_CREDENTIALS` for unconfirmed user) |
| `AUTH-AUD-02` | Medium | **RESOLVED** | `audit.service.ts:81-134`; unit Test 6 (`42501` error detected & `strict: true` throws `500`) |
| `AUTH-AUD-03` | Low | **RESOLVED** | `auth/callback/route.ts:25-28`; integration Test 3 (forces `/reset-password`) |
| `AUTH-AUD-04` | Medium | **PARTIALLY RESOLVED** *(Prod deferred)* | `rate-limit.ts` + 4 auth routes; unit Test 4. Upstash Redis + Vercel WAF required before prod |
| `AUTH-AUD-05` | Medium | **RESOLVED** *(for 2C.1/2C.2 scope)* | Unit (`6/6`) + Integration (`5/5`) suites; `guards.ts` role/tenant tests tracked as `AUTH-AUD-05b` for 2C.3 |
| `AUTH-AUD-06` | Low / Info | **RESOLVED** *(app layer)* | `client-ip.ts:11-38`; unit Test 3. Live Vercel edge header verification pending deployment |

---

## 13. Remaining Security Risks & Production Readiness Blockers
1. **Upstash Redis + Vercel WAF (`AUTH-AUD-04` / `OQ-06`):** Required before production launch; `enforceAuthRateLimit` fails closed (`503`) in non-local deployments without it.
2. **Production Transactional SMTP:** Required in Supabase Auth before production launch.
3. **Mandatory TOTP MFA:** Required for `super_admin` and `support_reviewer` before production launch.

---

## 14. Phase 2C.3 Readiness Recommendation
**Safe to proceed to Phase 2C.3** (protected `/pharmacy` and `/admin` layout shells, role/tenant guard tests `AUTH-AUD-05b`, and Phase 2C closure) upon explicit user approval.
