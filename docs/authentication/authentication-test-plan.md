# Authentication & Authorization Test Plan — PharmaSite (Phase 2C)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2C.0 — Readiness & Security Design  
**Date:** December 24, 2026  

> **Test Runner Note:** `vitest` is not yet installed in `package.json` (`AUD-2A-05`). Installing `vitest` as a devDependency is planned for **Phase 2C.1** (not 2C.0). No tests in this plan have been executed yet.

---

## 1. Unit Tests (Vitest — Pure Logic & Guards)
1. **Redirect Sanitizer (`sanitizeRedirectPath`):**
   - Positive: `/pharmacy`, `/admin/applications?page=2`, `/pharmacies/lucknow-med`.
   - Negative (Open Redirects): `https://evil.com`, `//evil.com`, `/\evil.com`, `javascript:alert(1)`, `///evil.com`, empty/whitespace → must fall back to safe default.
2. **Zod Auth Schemas:**
   - Reject weak passwords (<10 chars), invalid emails, oversized inputs, and unexpected role fields (`strict()` / stripped).
3. **Authorization Guards (`guards.ts` with mocked Supabase/DB responses):**
   - `requireAuthenticatedUser`: denies missing user (`401`), denies `user_profiles.status = 'disabled'` (`403`).
   - `requireGlobalRole`: allows `super_admin`; denies `support_reviewer` on `super_admin`-only actions (`403`); ignores `user_metadata.role`.
   - `requirePharmacyMembership`: allows matching active `owner`/`admin`/`staff`; denies inactive (`is_active = false`), ended (`effective_to != null`), wrong `pharmacy_id` (`403`), and suspended pharmacy mutations (`403`).
4. **Error Envelope (`ApiError`):**
   - Verifies zero stack traces, SQL messages, or internal table names leak in serialized HTTP responses.

---

## 2. Integration Tests (Local Supabase `5532x` + Next.js Route Handlers)
1. **Registration (`POST /api/v1/auth/register`):**
   - Positive: Creates `auth.users` + `user_profiles` (`status = 'active'`), zero `user_roles` or `pharmacy_memberships` rows; verification email captured in local Mailpit/Inbucket (`55324`).
   - Negative: Supplying `{ role: 'super_admin' }` or `{ member_role: 'owner' }` does not grant any role.
   - Negative: Duplicate email returns generic `201` without leaking account existence.
2. **Login (`POST /api/v1/auth/login`):**
   - Positive: Valid verified user receives `200` and `HttpOnly` auth cookies.
   - Negative: Wrong password / unknown email return identical generic `401`.
   - Negative: Disabled `user_profiles.status = 'disabled'` returns `403` and clears session.
   - Negative: Open redirect `next=//evil.com` is sanitized to default dashboard.
3. **Logout (`POST /api/v1/auth/logout`):**
   - Clears session cookies; subsequent protected API calls return `401`.
4. **Email Verification & Password Recovery (`/auth/callback`, `forgot-password`, `reset-password`):**
   - `forgot-password` returns identical generic `200` for registered and unregistered emails.
   - Invalid/expired callback `code` redirects to `/login?error=...` without crashing.
   - Password reset updates password and revokes prior session.
5. **Cross-Tenant & Privilege Escalation API Tests:**
   - Pharmacy A `owner` attempting to access Pharmacy B `pharmacy_id` receives `403`.
   - `support_reviewer` attempting `super_admin` mutation receives `403`.
   - Unauthenticated request to `/api/v1/pharmacy/*` or `/api/v1/admin/*` receives `401`.
6. **Cookie Security Assertions:**
   - Auth cookies set by Route Handlers include `HttpOnly`, `SameSite=Lax`, `Path=/` (and `Secure` in production config).

---

## 3. Browser / E2E Smoke Verification (Phase 2C.3)
- Unauthenticated visit to `/pharmacy` or `/admin` redirects to `/login?next=...`.
- Login as fictional `super_admin` → lands on `/admin`; login as Pharmacy A `owner` → lands on `/pharmacy`; Pharmacy A `owner` visiting `/admin` sees `403` Forbidden.
- Expired access token with valid refresh token refreshes transparently via Proxy/Middleware without logging out the user.
- Logout clears session and blocks browser back/reload access to `/pharmacy` and `/admin`.
