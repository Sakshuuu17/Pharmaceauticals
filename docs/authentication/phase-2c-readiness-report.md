# Phase 2C Readiness Report — Authentication & Core Server Services

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main`, commit `f43bc5055ca39e54dbfadab4cbb7a4068d8d0162`)  
**Phase:** 2C.0 — Implementation Readiness & Security Design (Planning Only)  
**Date:** December 24, 2026  

---

## 1. Executive Verdict

**Verdict: `CONDITIONAL PASS`** — Phase 2C.1 implementation is ready to begin locally against the isolated Phase 2B database (`pharmasite-local`), subject to three explicit technical prerequisites in Phase 2C.1 and unresolved external production gates:
1. **Generate `src/types/database.ts`** from local Supabase (`supabase gen types typescript --local`) before writing typed queries (currently a Phase 2A placeholder).
2. **Verify Next.js `16.5.3` `src/proxy.ts` vs `src/middleware.ts`** session-refresh convention during Phase 2C.1 build verification.
3. **Install `vitest`** in Phase 2C.1 (`AUD-2A-05`) so unit and integration tests can execute.
4. **Production Gates (Non-Blocking for Local 2C):** Transactional SMTP configuration, Upstash Redis / Vercel WAF rate limiting (`AUD-SEC-02`), and mandatory TOTP MFA enforcement for `super_admin` / `support_reviewer` remain required before production launch.

---

## 2. Existing Authentication Architecture (Verified in Codebase)

- **Framework:** Next.js `16.5.3` App Router, React `19.3.1`, TypeScript `6.0.3`, Zod `4.6.7`.
- **Supabase Clients:**
  - Browser (`src/lib/supabase/client.ts`): `createBrowserClient` using `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
  - Server (`src/lib/supabase/server.ts`): `createServerClient` (`server-only`) reading/writing Next.js `cookies()`.
  - Admin (`src/lib/supabase/admin.ts`): `createClient` (`server-only`) using `SUPABASE_SERVICE_ROLE_KEY`.
- **Auth Stubs (`src/lib/auth/guards.ts`):** `requireAuthenticatedUser()`, `requireGlobalRole()`, and `requirePharmacyMembership()` deliberately throw fail-closed errors (`Phase 2A`).
- **Role Types (`src/types/roles.ts`):** `GLOBAL_ROLES = ['super_admin', 'support_reviewer']` and `PHARMACY_MEMBER_ROLES = ['owner', 'admin', 'staff']`, matching PostgreSQL enums `public.global_role` and `public.pharmacy_member_role`.
- **Database Auth Foundations (Phase 2B):**
  - `app_internal.handle_new_user()` trigger auto-provisions `public.user_profiles` on `auth.users` insert.
  - `app_internal.has_global_role()`, `app_internal.is_super_admin()`, `app_internal.is_reviewer_or_admin()`, and `app_internal.is_pharmacy_member()` enforce active profile & membership checks at the RLS layer.
  - `public.audit_logs` has zero `INSERT` privileges for `anon`/`authenticated`, requiring server-only `service_role` writes via a dedicated `audit.service.ts`.

---

## 3. Authentication Implementation Blueprint
See [`authentication-implementation-plan.md`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/authentication/authentication-implementation-plan.md):
- **Registration:** Email/password + `full_name` only; strips/ignores any role fields; requires email verification; generic `201` response prevents enumeration; zero automatic pharmacy approval.
- **Login:** `signInWithPassword` + immediate `user_profiles.status === 'active'` check; generic `401` on invalid credentials; open-redirect protection via `sanitizeRedirectPath()`.
- **Logout:** `POST /api/v1/auth/logout` clears HTTP-only `@supabase/ssr` cookies and logs `auth.logout`.
- **Callback & Password Recovery:** PKCE/OTP exchange at `/auth/callback` with sanitized `next`; generic `forgot-password` (`200`); `reset-password` and `change-password` revoke prior sessions (`signOut({ scope: 'global' })`).

---

## 4. Authorization Design
See [`authorization-design.md`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/authentication/authorization-design.md):
- **Database Role Mapping:** `super_admin` & `support_reviewer` (`user_roles.role`), plus tenant roles `owner` (`pharmacy_owner`), `admin` (`pharmacy_manager`), `staff` (`pharmacy_staff`) in `pharmacy_memberships.member_role`.
- **Server Verification:** Always use `supabase.auth.getUser()` (never `getSession()` alone), verify `user_profiles.status === 'active'`, resolve roles from `user_roles` / `pharmacy_memberships` (never `user_metadata`), and enforce tenant scope before every protected action.
- **Support Reviewer Boundary:** Read/triage queues only (`requireAnyGlobalRole(['super_admin', 'support_reviewer'])`); denied (`403`) on all approval, verification, suspension, role-grant, and settings mutations.

---

## 5. Route Access Matrix
See [`route-access-matrix.md`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/authentication/route-access-matrix.md) for complete page-route and `/api/v1/*` coverage across public, guest-auth, `/pharmacy/*`, `/admin/*`, and `super_admin`-only routes.

---

## 6. Session Security Design
See [`session-security-design.md`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/authentication/session-security-design.md):
- `HttpOnly`, `SameSite=Lax`, `Path=/` cookies (`Secure` in production) via `@supabase/ssr`; zero `localStorage` tokens.
- Single-point refresh in Next.js Proxy/Middleware (`proxy.ts` / `middleware.ts`), `3600s` JWT expiry, refresh token rotation, per-request `user_profiles.status` check, and `dynamic = 'force-dynamic'` on protected routes.

---

## 7. Threat Model
See [`authentication-risk-register.md`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/authentication/authentication-risk-register.md) (`AUTH-R01` through `AUTH-R13`), covering privilege escalation, cross-tenant access, `getSession()` misuse, open redirects, account enumeration, brute-force, CSRF, token leakage, stale sessions, refresh races, auth caching, service-role exposure, and prod MFA/SMTP.

---

## 8. Testing Strategy
See [`authentication-test-plan.md`](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/authentication/authentication-test-plan.md) for unit tests (Vitest), local Supabase (`5532x`) integration tests, and browser smoke checks. No Phase 2C tests have been executed yet.

---

## 9. Subphase Roadmap
1. **Phase 2C.1 — Core Server Services & Session Proxy:** Generate `src/types/database.ts`, install `vitest`, implement `src/proxy.ts` (or `middleware.ts`), `session.service.ts`, `guards.ts`, `audit.service.ts`, `errors.ts`, `redirect.ts`, `rate-limit.ts`, and unit tests.
2. **Phase 2C.2 — Auth Route Handlers & Callback:** Implement `POST /api/v1/auth/{register,login,logout,forgot-password,reset-password,change-password}` and `GET /auth/callback` with Zod validation and local Supabase integration tests.
3. **Phase 2C.3 — Auth UI & Protected Layout Shells:** Implement `/login`, `/register`, `/forgot-password`, `/reset-password` and server-guarded `/pharmacy` & `/admin` layout shells, followed by E2E smoke tests and independent Phase 2C audit.

---

## 10. Open Decisions & Dependencies
- **Production SMTP Provider:** Required for production email verification and password reset (local testing uses `[local_smtp]` on port `55324`).
- **Distributed Rate Limiting (`AUD-SEC-02` / `OQ-06`):** Upstash Redis + Vercel WAF budget approval required before production.
- **MFA Rollout (`OQ-08` / `role-permission-matrix.md`):** TOTP MFA mandatory for `super_admin` and `support_reviewer` before production launch.
- **Granular `staff` vs `admin` Feature Permissions:** Deferred to Phase 2D (pharmacy dashboard) and Phase 2E (stock workflows) so unresolved business rules are not prematurely locked.

---

## 11. Implementation Blockers
- **Blocking Production Launch (Not Local 2C):** Unapproved paid infra (`OQ-06`), missing prod SMTP, and unresolved external legal/regulatory gates (`OQ-01`–`OQ-07`, `OQ-20`–`OQ-22`).
- **Non-Blocking Local Prerequisites (Handled at Start of 2C.1):** Regenerating `src/types/database.ts` and installing `vitest`.

---

## 12. Independent Self-Review & Recommended Next Step
- **Self-Review Result:** All 7 documents in `docs/authentication/` are internally consistent, aligned with the actual Phase 2B PostgreSQL enums (`global_role`, `pharmacy_member_role`) and RLS helpers (`app_internal.*`), preserve `audit_logs` immutability via `service_role` server-only logging, and avoid prematurely locking unresolved business workflows.
- **Recommended Next Step:** Await explicit user approval to begin **Phase 2C.1 — Core Server Services & Session Refresh Proxy**.
