# Phase 2C.1.1 — Independent Security and Implementation Audit Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f43bc50`)  
**Audit Type:** Strictly Read-Only Independent Audit *(Zero source-code modifications; zero production Supabase access; zero commits/pushes)*  
**Date:** December 24, 2026  

---

## 1. Executive Verdict

**Verdict: `CONDITIONAL PASS`**

Phase 2C.1 establishes a solid server-side Supabase SSR authentication foundation with `HttpOnly`, `SameSite=Lax`, `Path=/` cookies, Next.js `16.5.3` `src/proxy.ts` session refresh, `auth.getUser()` server verification, `user_profiles.status` enforcement, open-redirect sanitization, and strict `server-only` boundaries. **Zero Critical or High findings** were identified. However, **5 Medium** and **2 Low/Informational** findings require remediation during **Phase 2C.2** (before Phase 2C closure or production deployment).

---

## 2. Audit Scope & Limitations
- **Inspected:** Git baseline, `src/proxy.ts`, `src/lib/supabase/server.ts`, `src/lib/auth/guards.ts`, `src/services/auth/session.service.ts`, `src/services/audit/audit.service.ts`, `src/lib/security/redirect.ts`, `src/lib/http/errors.ts`, `src/lib/validation/auth.ts`, `src/app/api/v1/auth/{register,login,logout}/route.ts`, `src/app/auth/callback/route.ts`, `src/app/(auth)/**`, `src/components/auth/**`, `src/types/database.ts`, `scripts/test-auth-unit.mjs`, `scripts/test-auth-integration.mjs`, and `docs/authentication/phase-2c.1-implementation-report.md`.
- **Executed During Audit:** `git status`, `git diff --stat`, `npm run format:check`, `npm run lint`, `npm run typecheck`, `node --test scripts/test-auth-unit.mjs`.
- **Limitations:** Integration tests (`scripts/test-auth-integration.mjs`) and Webpack build (`npx next build --webpack`) were executed in Phase 2C.1 against `127.0.0.1:55321` and `127.0.0.1:3099`; live browser E2E flows and Mailpit email click-throughs were not executed.

---

## 3. Repository Baseline
- **Branch:** `main` at commit `f43bc5055ca39e54dbfadab4cbb7a4068d8d0162`.
- **Modified Tracked Files (3):** `src/lib/auth/guards.ts`, `src/lib/supabase/server.ts`, `src/types/database.ts`.
- **Untracked Phase 2C.1 Files:** `src/proxy.ts`, `src/lib/{http,security,validation/auth.ts}`, `src/services/{audit,auth}`, `src/app/api/v1/auth/*`, `src/app/auth/callback/route.ts`, `src/app/(auth)/*`, `src/components/auth/*`, `scripts/test-auth-{unit,integration}.mjs`, `docs/authentication/*`.
- **Discrepancies Found:** None between `phase-2c.1-implementation-report.md` and the actual repository file inventory.
- **Local Isolation:** Local Supabase targets `127.0.0.1:55321` (`pharmasite-local`); zero production credentials or `.env` files exist in the repository.

---

## 4. Authentication Security Findings

### `AUTH-AUD-01` — Account Enumeration Signal via `EMAIL_NOT_VERIFIED` on Login (**MEDIUM**)
- **Affected File:** `src/app/api/v1/auth/login/route.ts:48-57`
- **Description:** When `signInWithPassword` returns an error containing `"email not confirmed"`, the route returns HTTP `401` with code `EMAIL_NOT_VERIFIED` and message `"Please verify your email address before signing in."`, distinct from `INVALID_CREDENTIALS` (`"Invalid email or password."`).
- **Exploit / Failure Scenario:** An attacker who guesses or knows a user's password (or tests an unconfirmed account) receives a distinct error code confirming the email is registered and unverified, partially undermining `AUTH-R05` anti-enumeration.
- **Impact:** Minor account-state leakage on unconfirmed accounts.
- **Reproduction Evidence:** Code inspection of `src/app/api/v1/auth/login/route.ts:48-57`.
- **Required Correction:** Return the uniform `401 INVALID_CREDENTIALS` (`"Invalid email or password."`) or a generic message that does not distinguish account existence/verification state (or require email confirmation resend flow without leaking state).
- **Blocks Phase 2C.2?** **No** (remediate as part of Phase 2C.2).

### `AUTH-AUD-02` — Silent Audit-Write Failure in `recordAuditEvent()` (**MEDIUM**)
- **Affected File:** `src/services/audit/audit.service.ts:61-75`
- **Description:** `recordAuditEvent()` awaits `admin.from('audit_logs').insert(...)` without destructuring `{ error }`. Because `@supabase/supabase-js` returns `{ error }` instead of throwing on SQL/RLS/constraint errors, failed `audit_logs` inserts are silently ignored.
- **Exploit / Failure Scenario:** If `SUPABASE_SERVICE_ROLE_KEY` is misconfigured or an `audit_logs` constraint fails, authentication events (`auth.login.succeeded`, `auth.registered`) silently vanish with no server log warning.
- **Impact:** Loss of audit trail visibility during misconfiguration or DB errors.
- **Reproduction Evidence:** Code inspection of `src/services/audit/audit.service.ts:63-74`.
- **Required Correction:** Inspect `const { error } = await admin.from('audit_logs').insert(...)` and log a structured non-sensitive warning on failure (without exposing tokens, passwords, or raw PII), and add a strict mode for mandatory compliance mutations.
- **Blocks Phase 2C.2?** **No** (remediate in Phase 2C.2).

---

## 5. Authorization & Tenant-Isolation Findings
- **Verified Safe:**
  - `src/lib/auth/guards.ts` and `src/services/auth/session.service.ts` use `supabase.auth.getUser()` (`session.service.ts:24`), verify `user_profiles.status === 'active'` (`session.service.ts:74-82`), and read roles exclusively from `public.user_roles` (`session.service.ts:94-97`) and `public.pharmacy_memberships` (`session.service.ts:112-118`).
  - Role enums match PostgreSQL (`global_role`: `'super_admin' | 'support_reviewer'`; `pharmacy_member_role`: `'owner' | 'admin' | 'staff'`).
  - `requirePharmacyMembership()` (`guards.ts:86-117`) rejects multi-pharmacy ambiguity unless `targetPharmacyId` is explicitly matched against active memberships.
  - Client-side `user_metadata` is never trusted for privileges (`register/route.ts` only forwards `full_name`).

---

## 6. Proxy & Session Findings
- **Verified Safe:**
  - `src/proxy.ts` is correctly placed and exports `proxy(request: NextRequest)` + `config.matcher` excluding `_next/static`, `_next/image`, `favicon.ico`, and image extensions (`src/proxy.ts:73-77`).
  - Both `src/proxy.ts:41-47` and `src/lib/supabase/server.ts:28-34` enforce `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, and `secure: isHttps` (when `NEXT_PUBLIC_SITE_URL` starts with `https://`).
  - Public routes (`/`, `/login`, `/register`, `/api/health`) are not accidentally blocked.
- **Observation (`AUTH-AUD-03` — LOW):**
  - `src/app/auth/callback/route.ts:8-13` already includes `'recovery'` in `ALLOWED_OTP_TYPES` and defaults `safeNext` to `'/pharmacy'` (`route.ts:26`). Until `/reset-password` is implemented in Phase 2C.2, a recovery link without `next=/reset-password` would redirect to `/pharmacy` instead of `/reset-password`. **Action:** In Phase 2C.2, force `type === 'recovery'` to redirect to `/reset-password` when `next` is absent.

---

## 7. Audit Logging Findings
- `audit.service.ts` is strictly guarded by `import 'server-only'`, hashes client IPs with SHA-256 (`hashClientIp`), strips keys matching `/password|token|secret|authorization|cookie|key|credential/i`, and uses `createSupabaseAdminClient()` (`service_role`) solely on the server.
- See `AUTH-AUD-02` above regarding unchecked `{ error }` on `.insert(...)`.

---

## 8. API Security Findings

### `AUTH-AUD-04` — Unimplemented Rate Limiting on Auth Mutations (**MEDIUM**)
- **Affected Files:** `src/app/api/v1/auth/register/route.ts`, `src/app/api/v1/auth/login/route.ts`
- **Description:** Neither endpoint invokes a rate-limiter check yet, and `ipAddress` relies on raw `x-forwarded-for` (`login/route.ts:27-28`, `register/route.ts:44-45`).
- **Impact:** Brute-force login and registration flooding are not throttled at the application layer.
- **Required Correction:** Implement the rate-limiter abstraction in Phase 2C.2 and wire distributed rate limiting (`Upstash Redis` + `Vercel WAF` per `AUD-SEC-02`) before production launch.
- **Blocks Phase 2C.2?** **No** (blocks production launch; implement abstraction in 2C.2).

---

## 9. Test-Quality Findings

### `AUTH-AUD-05` — Missing Execution Coverage for `guards.ts`, `session.service.ts`, and Post-Logout Session Invalidation (**MEDIUM**)
- **Affected Files:** `scripts/test-auth-unit.mjs`, `scripts/test-auth-integration.mjs`
- **Description:**
  1. `scripts/test-auth-unit.mjs` (2 tests) exercises only `sanitizeRedirectPath`; `registerSchema`, `loginSchema`, `ApiError`, `guards.ts`, and `session.service.ts` have zero executed unit or integration tests in Phase 2C.1.
  2. `scripts/test-auth-integration.mjs:159-166` (Test 6: Logout) asserts only `logoutRes.status === 200` and `logoutBody.ok === true`; it does **not** verify that `Set-Cookie` clears auth cookies or that reusing the pre-logout cookie fails against a protected route.
  3. `scripts/test-auth-integration.mjs:33-38` deletes `user_profiles` and `auth.users` in cleanup, leaving test `audit_logs` rows in local DB (acceptable for local disposable DB, though worth noting).
- **Required Correction:** In Phase 2C.2, add unit/integration tests covering `guards.ts` (`requireAuthenticatedUser`, `requireGlobalRole`, `requireAnyGlobalRole`, `requirePharmacyMembership`), `session.service.ts`, Zod schemas, and post-logout cookie clearing / session invalidation.
- **Blocks Phase 2C.2?** **No** (must be completed in Phase 2C.2).

### `AUTH-AUD-06` — `x-forwarded-for` Header Trust Assumption (**LOW / INFORMATIONAL**)
- **Affected Files:** `src/app/api/v1/auth/login/route.ts:27-28`, `src/app/api/v1/auth/register/route.ts:44-45`, `src/app/api/v1/auth/logout/route.ts:20-21`
- **Description:** `x-forwarded-for` can be spoofed unless overwritten by a trusted reverse proxy (e.g., Vercel Edge). Currently used only for SHA-256 `ip_hash` in `audit_logs`.
- **Required Correction:** Ensure production rate limiting uses trusted edge headers (`x-real-ip` / Vercel WAF) rather than raw client-supplied `x-forwarded-for`.
- **Blocks Phase 2C.2?** **No**.

---

## 10. Build & Quality Verification
- `npm run format:check` — **PASS** (exit code `0`)
- `npm run lint` — **PASS** (exit code `0`)
- `npm run typecheck` — **PASS** (exit code `0`)
- `node --test scripts/test-auth-unit.mjs` — **PASS** (`2/2` tests passed)
- **Production Build (from Phase 2C.1):**
  - `npm run build` (Turbopack default) failed in this macOS sandbox environment due to `connect EPERM 127.0.0.1` loopback socket error on PostCSS worker processes.
  - `npx next build --webpack` **PASSED** (exit code `0`), building all routes and `ƒ Proxy (Middleware)`.

---

## 11. Outstanding Production Dependencies
1. Production transactional SMTP provider configured in Supabase Auth.
2. Distributed rate limiting (`Upstash Redis` + `Vercel WAF` per `AUD-SEC-02` / `OQ-06`).
3. Mandatory TOTP MFA enrollment for `super_admin` and `support_reviewer` before production launch.
4. Strict `Content-Security-Policy` header (`AUD-2A-01`) finalized before launch.

---

## 12. Required Remediation Items (Targeted for Phase 2C.2)
1. **`AUTH-AUD-01` (Medium):** Remove distinct `EMAIL_NOT_VERIFIED` code/message on `POST /api/v1/auth/login` to prevent unconfirmed-account enumeration.
2. **`AUTH-AUD-02` (Medium):** Check `{ error }` returned by `admin.from('audit_logs').insert(...)` in `recordAuditEvent()`.
3. **`AUTH-AUD-03` (Low):** Force `type=recovery` in `/auth/callback` to default to `/reset-password` once `/reset-password` is added in Phase 2C.2.
4. **`AUTH-AUD-04` (Medium):** Add rate-limiter interface in Phase 2C.2 (and distributed Upstash/WAF backing before production).
5. **`AUTH-AUD-05` (Medium):** Add automated tests for `guards.ts`, `session.service.ts`, Zod schemas, and post-logout cookie clearing / session invalidation.

---

## 13. Phase 2C.2 Readiness Recommendation
**Safe to proceed to Phase 2C.2** upon explicit user approval, provided `AUTH-AUD-01`, `AUTH-AUD-02`, `AUTH-AUD-03`, `AUTH-AUD-04` (interface), and `AUTH-AUD-05` are resolved within Phase 2C.2.
