# Authentication & Session Threat Model / Risk Register — PharmaSite (Phase 2C)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2C.0 — Readiness & Security Design  
**Date:** December 24, 2026  

---

| ID | Threat / Risk | Attack Scenario | Mitigation | Required Tests | Residual Risk |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **AUTH-R01** | **Privilege Escalation via Signup / Metadata** | Attacker sends `role: "super_admin"` in signup payload or edits `user_metadata` via browser client | Ignore/strip role fields on signup; read roles strictly from `user_roles` & `pharmacy_memberships` (RLS-locked); never read `user_metadata` for authz | Integration test sending `role: "super_admin"` on register + unit test with spoofed `user_metadata` | **Low** (enforced at both server & DB RLS) |
| **AUTH-R02** | **Cross-Tenant Access** | Pharmacy A user passes Pharmacy B's `pharmacy_id` in URL, query, or JSON body | Derive/verify `pharmacy_id` against `pharmacy_memberships` (`is_active = true`, `effective_to IS NULL`) server-side + PostgreSQL RLS | Integration test: Pharmacy A owner requesting Pharmacy B `pharmacy_id` → `403` | **Low** |
| **AUTH-R03** | **Trusting `getSession()` on Server** | Server Component/API trusts unverified cookie payload via `auth.getSession()` | Always call `auth.getUser()` on the server + verify `user_profiles.status = 'active'` | Code review / lint rule + unit test with disabled profile | **Low** |
| **AUTH-R04** | **Open Redirect** | Attacker crafts `/login?next=//evil.com` or `/auth/callback?next=https://evil.com` | Enforce `sanitizeRedirectPath()` (must start with single `/`, no `//`, `/\`, or scheme) | Unit tests for all malicious redirect payloads | **Low** |
| **AUTH-R05** | **Account Enumeration** | Attacker probes `/register`, `/login`, or `/forgot-password` to discover valid emails | Generic `201`/`200`/`401` messages across register, login, and forgot-password | Integration test comparing responses for existing vs non-existing emails | **Low** |
| **AUTH-R06** | **Brute-Force / Credential Stuffing** | Automated login or password-reset flooding | Rate-limiter interface on auth mutations (fail-closed); Upstash Redis + Vercel WAF required before production (`AUD-SEC-02`) | Rate-limit unit/integration test | **Medium** until Upstash Redis / Vercel WAF is provisioned in production |
| **AUTH-R07** | **CSRF on Logout / Mutations** | Malicious site triggers `<img src="/api/v1/auth/logout">` or cross-site form POST | `POST`-only logout; `SameSite=Lax` `HttpOnly` cookies; Next.js Server Action origin checks | Verify `GET /api/v1/auth/logout` returns `405` | **Low** |
| **AUTH-R08** | **Token Leakage / XSS** | Client JS reads auth tokens from `localStorage` or logs | Store tokens only in `HttpOnly` cookies via `@supabase/ssr`; never log tokens/passwords in `audit_logs` or errors | Cookie attribute inspection + audit log payload test | **Low** |
| **AUTH-R09** | **Stale Session After Disable / Password Reset** | Disabled user or compromised token continues using cached JWT up to 1 hour | Check `user_profiles.status = 'active'` in `requireAuthenticatedUser()` on every request; `signOut({ scope: 'global' })` on password reset | Integration test: disable user → immediate `403` even with valid JWT | **Low** |
| **AUTH-R10** | **Concurrent Session Refresh Race** | Parallel SSR/API calls refresh the same token simultaneously | Single-point refresh in Next.js Proxy/Middleware (`proxy.ts`) + safe try/catch in `server.ts` | Browser multi-request navigation test | **Low–Medium** (monitor in 2C.3) |
| **AUTH-R11** | **Incorrect Authorization Caching** | Next.js caches a protected response or module-level role map across users | All protected routes read `cookies()` (`dynamic = 'force-dynamic'`); zero module-level auth state | Verify `force-dynamic` on auth/protected API routes | **Low** |
| **AUTH-R12** | **Service-Role Exposure** | `SUPABASE_SERVICE_ROLE_KEY` imported in client bundle or used to bypass RLS carelessly | `import 'server-only'` on `admin.ts` and `audit.service.ts`; `admin` client restricted to `recordAuditEvent()` and `super_admin`-verified flows | Next.js production build bundle check + static audit | **Low** |
| **AUTH-R13** | **Missing Prod MFA & SMTP** | `super_admin` without MFA or missing prod SMTP breaks recovery/verification | Documented production gates: TOTP MFA for `super_admin`/`support_reviewer` and verified SMTP before launch | Pre-production checklist | **Blocked** on prod infra decisions |
