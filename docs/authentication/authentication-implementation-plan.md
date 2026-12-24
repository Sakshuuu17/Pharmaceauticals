# Authentication Implementation Plan — PharmaSite (Phase 2C)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2C.0 — Readiness & Security Design (Planning Only)  
**Date:** December 24, 2026  

---

## 1. Scope & Architecture Alignment
Phase 2C implements Supabase Authentication (`@supabase/ssr`), session refresh, role/tenant authorization guards, and core server-side services without modifying database schema or implementing downstream pharmacy/admin business features.

### Existing Foundation Verified
- **Next.js:** `16.5.3` App Router (`src/app/(public)`, `src/app/(auth)`, `src/app/(dashboard)/pharmacy`, `src/app/(dashboard)/admin`, `src/app/api/health`).
- **Supabase Clients:**
  - `src/lib/supabase/client.ts` (`createBrowserClient`)
  - `src/lib/supabase/server.ts` (`createServerClient` with `server-only`)
  - `src/lib/supabase/admin.ts` (`createClient` with `SUPABASE_SERVICE_ROLE_KEY`, `server-only`)
- **Database Types:** `src/types/database.ts` is currently a Phase 2A placeholder (`Tables: Record<string, never>`) and **must** be regenerated from local Supabase (`supabase gen types typescript --local > src/types/database.ts`) as the first step of Phase 2C.1.
- **Database Signup Trigger:** `app_internal.handle_new_user()` (`20261224000002_identity_and_roles.sql`) automatically inserts `public.user_profiles (id, full_name, status='active')` on `auth.users` insert.

---

## 2. Authentication Flows

### A. Registration (`POST /api/v1/auth/register` + `/register` page)
- **Input Validation (Zod):** `full_name` (trimmed, 2–120 chars), `email` (`emailSchema`), `password` (min 10 chars, max 128 chars, basic complexity/leaked-password check).
- **Security Rules:**
  - Reject or ignore any client-supplied `role`, `global_role`, `pharmacy_id`, or `member_role` fields.
  - Call `supabase.auth.signUp({ email, password, options: { data: { full_name }, emailRedirectTo: `${siteUrl}/auth/callback?next=/pharmacy` } })`.
  - **Email Verification:** Required before onboarding/dashboard access (`email_confirmed_at` checked server-side).
  - **Duplicate Account Handling & Enumeration Prevention:** Return HTTP `201` with a generic verification-sent message regardless of whether the email already exists (when Supabase `enable_confirmations` is active, obfuscated/generic response prevents account enumeration).
  - **No Automatic Pharmacy Approval:** New users receive only a `user_profiles` row (`status = 'active'`). No `user_roles` or `pharmacy_memberships` are created at signup.
  - **Audit Event:** Log `auth.registered` (with hashed IP, user ID if newly created, no raw password).

### B. Login (`POST /api/v1/auth/login` + `/login` page)
- **Input Validation (Zod):** `email`, `password`, optional `next` redirect path.
- **Security Rules:**
  - Call `supabase.auth.signInWithPassword({ email, password })`.
  - **Account Status Check:** Immediately verify `user_profiles.status === 'active'`. If `'disabled'`, immediately call `supabase.auth.signOut()` and return generic `403` (`ACCOUNT_DISABLED`).
  - **Generic Error Messages:** Invalid credentials or unverified email return generic `401` (`Invalid email or password` or `Please verify your email before signing in` — never reveal whether an email is registered on bad password).
  - **Open-Redirect Protection (`sanitizeRedirectPath`):** `next` must start with a single `/` and must NOT start with `//`, `/\`, or contain protocol schemes (`http:`, `javascript:`). Fallback to role-appropriate default (`/admin` for `super_admin`/`support_reviewer`, `/pharmacy` otherwise).
  - **Rate Limiting:** Apply rate-limiter interface (10 req / 15 min / IP target per `api-design.md`).
  - **Audit Event:** Log `auth.login.succeeded` or `auth.login.failed` (no passwords/tokens).

### C. Logout (`POST /api/v1/auth/logout`)
- **Behavior:** Require `POST` (prevents CSRF via `<img src>` GET prefetch). Call `supabase.auth.signOut()` via `@supabase/ssr` server client so HTTP-only auth cookies are cleared.
- **Post-Logout Behavior:** Redirect or return `200 { ok: true }`. Subsequent requests to protected routes (`/pharmacy/*`, `/admin/*`, `/api/v1/pharmacy/*`, `/api/v1/admin/*`) must fail closed (`401` for APIs, redirect to `/login` for pages).
- **Audit Event:** Log `auth.logout`.

### D. Email Verification & Auth Callback (`GET /auth/callback`)
- **PKCE / Token Exchange:** Exchange `code` via `supabase.auth.exchangeCodeForSession(code)` (or verify `token_hash` + `type` via `verifyOtp` for recovery/email confirmation).
- **Redirect Safety:** Validate `next` using `sanitizeRedirectPath(next)` before `NextResponse.redirect(...)`.
- **Error Handling:** On invalid/expired code, redirect to `/login?error=auth_callback_failed` without exposing raw Supabase internals.

### E. Password Management
1. **Forgot Password (`POST /api/v1/auth/forgot-password`):**
   - Validate `email`. Call `supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl}/auth/callback?next=/reset-password` })`.
   - Always return `200` with a generic message (`If an account exists for that email, a password reset link has been sent.`).
   - Rate limit: 3 req / hr / IP target.
2. **Reset Password (`POST /api/v1/auth/reset-password` + `/reset-password` page):**
   - Requires an active recovery session established via `/auth/callback`.
   - Validate new password (≥10 chars) + confirmation match.
   - Call `supabase.auth.updateUser({ password })`.
   - **Session Revocation:** Call `supabase.auth.signOut({ scope: 'global' })` or require fresh login after password reset so prior compromised sessions are invalidated, and log `auth.password_reset`.
3. **Authenticated Password Change (`POST /api/v1/auth/change-password`):**
   - Requires `requireAuthenticatedUser()`.
   - Verify current password by re-authenticating or checking current session, update password via `updateUser`, revoke other sessions (`scope: 'others'` / `'global'`), and log `auth.password_changed`.

---

## 3. SMTP & Email Delivery Dependencies
- **Local Development:** `supabase/config.toml` enables `[local_smtp]` on port `55324` (`Inbucket` / Mailpit local capture). Email verification and password reset flows can be tested locally without external SMTP.
- **Production / Staging:** Requires an approved transactional SMTP provider (e.g., Resend / Postmark / AWS SES) configured in Supabase Auth settings. **Do not invent or hardcode SMTP credentials in Phase 2C.**

---

## 4. Core Server-Side Services (`src/services/`)
All sensitive services use `import 'server-only';`:
- `src/services/auth/session.service.ts` — `getAuthenticatedUser()`, `getUserProfile()`, `getGlobalRoles()`, `getPharmacyMemberships()`.
- `src/lib/auth/guards.ts` — `requireAuthenticatedUser()`, `requireVerifiedUser()`, `requireGlobalRole()`, `requireAnyGlobalRole()`, `requirePharmacyMembership()`.
- `src/services/audit/audit.service.ts` — `recordAuditEvent()` using `createSupabaseAdminClient()` (`service_role`) strictly server-side after authorization, sanitizing metadata (never logging passwords, tokens, or raw PII dumps).
- `src/lib/http/errors.ts` — Standardized `ApiError` (`400`, `401`, `403`, `404`, `409`, `429`, `500`) matching `{ error: { code, message } }`.
- `src/lib/security/redirect.ts` — `sanitizeRedirectPath()`.
- `src/lib/security/rate-limit.ts` — Pluggable rate-limiter interface (fail-closed contract on auth mutations; local in-memory dev adapter clearly marked non-production, ready for Upstash Redis / Vercel WAF in production).

---

## 5. Phased Implementation Roadmap

| Subphase | Scope | Dependencies | Key Deliverables |
| :--- | :--- | :--- | :--- |
| **2C.1** | Type generation, Proxy/Middleware session refresh, `session.service.ts`, `guards.ts`, `audit.service.ts`, `errors.ts`, `redirect.ts`, `rate-limit.ts`, Vitest setup | Phase 2B local DB | Regenerated `database.ts`, `src/proxy.ts` (or `middleware.ts`), core server services, unit tests |
| **2C.2** | Auth Route Handlers (`register`, `login`, `logout`, `forgot-password`, `reset-password`, `change-password`, `GET /auth/callback`) + Zod schemas | Phase 2C.1 | Working SSR auth endpoints + integration tests against local Supabase |
| **2C.3** | Minimal Auth UI pages (`/login`, `/register`, `/forgot-password`, `/reset-password`) + protected layout shell checks (`/pharmacy`, `/admin`) | Phase 2C.2 | Auth UI + end-to-end verification + Phase 2C independent audit |
