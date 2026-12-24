# Route Access Matrix — PharmaSite (Phase 2C)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2C.0 — Readiness & Security Design  
**Date:** December 24, 2026  

---

## 1. Page Route Groups

| Route Pattern | Auth Required? | Required Global Role | Required Pharmacy Membership | Membership Status | Unauthenticated Behavior | Unauthorized Behavior |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| `/`, `/pharmacies`, `/pharmacies/[slug]`, `/about`, `/contact`, `/privacy`, `/terms` | No | None | None | — | Public render (curated `public_*` views only) | — |
| `/login`, `/register`, `/forgot-password` | No (guest-oriented) | None | None | — | Render auth page | Redirect authenticated users to `/pharmacy` or `/admin` (based on role) |
| `/reset-password` | Yes (recovery session) | None | None | — | Redirect to `/forgot-password` | — |
| `/auth/callback` | No (exchanges code/token) | None | None | — | Exchange code; redirect to `/login?error=...` on failure | Sanitized redirect (`next`) |
| `/pharmacy`, `/pharmacy/*` | **Yes** (verified email + `active` profile) | None | Optional on `/pharmacy/onboarding`; **Required** (`owner` \| `admin` \| `staff`) on pharmacy management routes | `is_active = true`, `effective_to IS NULL` | Redirect to `/login?next=...` | `403` Forbidden / onboarding prompt if no membership |
| `/admin`, `/admin/applications/*`, `/admin/pharmacies/*`, `/admin/stock-monitoring` | **Yes** (`active` profile) | `super_admin` \| `support_reviewer` | None | — | Redirect to `/login?next=...` | `403` Forbidden |
| `/admin/users/*`, `/admin/settings`, `/admin/audit-logs`, `/admin/privacy-requests` | **Yes** (`active` profile) | **`super_admin` only** | None | — | Redirect to `/login?next=...` | `403` Forbidden (including for `support_reviewer`) |

---

## 2. API Endpoints (`/api/*`)

| Endpoint Group | Auth Required? | Required Role / Membership | Unauthenticated | Unauthorized | Notes |
| :--- | :---: | :--- | :---: | :---: | :--- |
| `GET /api/health` | No | None | `200` | — | Public health check (no secrets/DB internals) |
| `POST /api/v1/auth/register` | No | None | — | — | Generic `201`; ignores any role fields |
| `POST /api/v1/auth/login` | No | None | — | `401` / `403` (disabled) | Rate-limited; sets `HttpOnly` cookies |
| `POST /api/v1/auth/forgot-password` | No | None | — | — | Always generic `200`; rate-limited |
| `GET /api/auth/callback` (or `/auth/callback`) | No | Valid PKCE code / OTP token | Redirect `/login?error=...` | — | Sanitizes `next` |
| `POST /api/v1/auth/logout` | Recommended / Idempotent | Active session | `200` (clears cookies) | — | `POST` only (CSRF protection) |
| `POST /api/v1/auth/reset-password` | **Yes** (recovery session) | Authenticated user | `401` | — | Updates password + revokes sessions |
| `POST /api/v1/auth/change-password` | **Yes** | Authenticated `active` user | `401` | `403` (disabled) | Updates password + revokes sessions |
| `GET /api/v1/auth/me` *(optional helper)* | **Yes** | Authenticated `active` user | `401` | `403` (disabled) | Returns profile + global roles + active memberships |
| `GET/POST/PATCH/DELETE /api/v1/pharmacy/*` | **Yes** (verified email + `active` profile) | Active `pharmacy_memberships` (`owner` \| `admin` \| `staff` per action) | `401` | `403` | Tenant-scoped to verified `pharmacy_id` |
| `GET /api/v1/admin/*` (read queues) | **Yes** | `super_admin` \| `support_reviewer` | `401` | `403` | Reviewer read-only |
| `POST/PATCH /api/v1/admin/*` (decisions, verify, suspend, roles, settings) | **Yes** | **`super_admin` only** | `401` | `403` | `support_reviewer` denied (`403`) |

> **Note:** Unresolved business workflows (e.g., exact `staff` vs `admin` permissions on stock publication or hospital PTR/PTC) remain deferred to later phases (`2D`–`2F`) and are not finalized here.
