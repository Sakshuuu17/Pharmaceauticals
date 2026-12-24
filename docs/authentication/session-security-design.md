# Session Security Design — PharmaSite (Phase 2C)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2C.0 — Readiness & Security Design  
**Date:** December 24, 2026  

---

## 1. Cookie & Token Handling (`@supabase/ssr`)
- **Storage Mechanism:** Supabase access and refresh tokens are stored exclusively in **`HttpOnly`, `SameSite=Lax`, `Path=/`** cookies managed by `@supabase/ssr` (`createServerClient` in `src/lib/supabase/server.ts` and Proxy/Middleware).
- **`Secure` Flag:** Automatically enforced in HTTPS production (`NODE_ENV === 'production'`); allowed over `http://localhost:3000` in local development.
- **No `localStorage` Tokens:** Browser code (`createSupabaseBrowserClient`) must never manually persist JWTs in `localStorage` or `sessionStorage`.

---

## 2. Next.js 16 Proxy / Middleware Session Refresh (`AUD-2A-02`, `AUD-2A-03`)
- **Next.js 16.5.3 Note:** Next.js 16 uses `src/proxy.ts` (`export async function proxy(request: NextRequest)`) as the replacement for `middleware.ts` (`middleware.ts` is deprecated in Next.js 16). Phase 2C.1 must verify `proxy.ts` behavior with `next build` and `@supabase/ssr`.
- **Refresh Flow:**
  1. Instantiate `createServerClient` inside the Proxy/Middleware with `request.cookies.getAll()` and a `setAll` handler that writes refreshed cookies to **both** `request.cookies` (for downstream Server Components in the same request) and `response.cookies` (for the browser).
  2. Call `await supabase.auth.getUser()` on every request matching non-static routes (excluding `/_next/static`, `/_next/image`, `favicon.ico`, and static assets).
  3. **Important Boundary:** Proxy/Middleware provides **session refresh and UX redirects** for unauthenticated page requests to `/pharmacy/*` and `/admin/*`, **never** the sole authorization boundary. Every Server Component, Server Action, and Route Handler must still call `requireAuthenticatedUser()` / `requireGlobalRole()` / `requirePharmacyMembership()`.

---

## 3. Session Lifecycle, Expiry & Concurrency

| Aspect | Design |
| :--- | :--- |
| **Access Token (JWT) Expiry** | `3600s` (1 hour), matching `supabase/config.toml` (`jwt_expiry = 3600`). |
| **Refresh Token Rotation** | Handled by Supabase Auth (`enable_refresh_token_rotation` default ON). Proxy/Middleware refreshes expired access tokens transparently before Server Component rendering. |
| **Concurrent Requests** | If parallel requests arrive with a just-expired access token, Supabase refresh-token reuse detection / grace window handles rotation; Server Components never write cookies directly (caught safely in `server.ts`), relying on Proxy/Middleware for single-point cookie emission. |
| **Stale / Disabled Accounts** | Because JWTs remain cryptographically valid until `exp` (up to 1h), `requireAuthenticatedUser()` **must** check `user_profiles.status === 'active'` on every protected server request so disabling an account takes effect immediately rather than waiting for JWT expiry. |
| **Password Reset / Change** | Calls `supabase.auth.signOut({ scope: 'global' })` (or `'others'`) so stolen/old refresh tokens cannot mint new sessions. |
| **Logout** | `POST /api/v1/auth/logout` invokes `supabase.auth.signOut()` and clears `@supabase/ssr` auth cookies. |

---

## 4. Caching & Authorization Safety
- **Zero Static Caching of Auth State:** Protected layouts, Route Handlers, and `require*` guards must opt out of static caching (reading `cookies()` automatically marks Next.js App Router routes dynamic; API routes also set `export const dynamic = 'force-dynamic'`).
- **No Cross-Request Global Mutable State:** Never cache `user_roles` or `pharmacy_memberships` in module-level variables. Resolve per request.
