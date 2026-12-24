# API Design — PharmaSite (Proposed Blueprint)

**Document Status:** Corrected — Phase 1.6 Approved Architecture Corrections (v1.1)  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.1  

> **Blueprint Only:** No API routes or Server Actions are implemented in Phase 1. Routes marked `(SA)` may be implemented as Next.js Server Actions for internal dashboard forms; public/webhook/file endpoints use HTTP Route Handlers (`/api/v1/...`).

Standard Error Envelope: `{ "error": { "code": "STRING", "message": "User-safe message" } }`  
Common HTTP Errors: `400` Validation | `401` Unauthenticated | `403` Forbidden | `404` Not Found | `409` Conflict | `429` Rate Limited | `500` Internal Error.

---

## 1. Public Discovery & Complaints Endpoints *(No Auth)*

| Method & Endpoint | Purpose | Auth / Role | Validation | Success Response | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/pharmacies` | Search/filter active directory | None (`public`) | `q`, `district`, `city`, `pincode`, `type`, `page` (≤50/page) | `200` paginated public cards | 60 req/min/IP |
| `GET /api/v1/pharmacies/:slug` | Public profile (also SSR) | None (`public`) | Valid slug regex | `200` public profile + active pharmacist(s) + current snapshot + neutral banner if suspended/closed | 120 req/min/IP |
| `GET /api/v1/medicines/search` | Search published medicine stock | None (`public`) | `q` (min 2 chars), `district`, `category`, `page` | `200` items + `last_updated_at` IST + stale flag | 60 req/min/IP |
| `POST /api/v1/complaints` | Submit public complaint / correction | None (`public`) | `pharmacy_slug`, `category`, `description` (min/max len), optional email/phone, bot token | `201` `{ ticket_code }` | **5 req/hr/IP** |
| `GET /api/health` *(AUD-DB-07)* | Lightweight uptime health probe | None (`public`) | None | `200 { "status": "ok" }` (no secrets/DB internals) | 60 req/min/IP |
| `POST /api/v1/privacy-requests` | Submit DPDP export/correction/erasure | None / Auth | Request type, identity verification contact, description; **manual/verified ID check required before releasing any export (`AUD-SEC-03`)** | `201` `{ request_code }` | **5 req/hr/IP** |

---

## 2. Authentication Endpoints *(Supabase Auth SSR Wrappers)*

| Method & Endpoint | Purpose | Auth | Validation | Response / Security Notes | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST /api/v1/auth/register` | Create base user account (`user_profiles` — *`AUD-DB-05`*) | None | Email, strong password (≥10 chars), full name | `201` generic verification-sent message (**no role param accepted**; onboarding grants `pharmacy_memberships.member_role = 'owner'`) | 5 req/hr/IP |
| `POST /api/v1/auth/login` | Sign in + set HTTP-only cookie | None | Email, password (+ TOTP if MFA) | `200` session set | 10 req/15m/IP |
| `POST /api/v1/auth/logout` | Clear session cookies | Auth | None | `200` signed out | Standard |
| `POST /api/v1/auth/forgot-password` | Trigger reset email | None | Valid email | `200` **always generic** (prevents enumeration) | 3 req/hr/IP |
| `POST /api/v1/auth/reset-password` | Complete recovery token | Reset token | Strong password | `200` password updated; old sessions revoked | 5 req/hr/IP |

---

## 3. Pharmacy Admin Endpoints *(Scoped Strictly to Authenticated User's Active `pharmacy_id`)*

| Method & Endpoint | Purpose | Role | Tenant Check | Validation & Key Behavior | Audit? |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `GET /api/v1/pharmacy/profile` *(AUD-DB-07)* | Read own pharmacy profile | `owner` / `admin` / `staff` | Active membership | Returns own pharmacy draft/live fields | No |
| `GET /api/v1/pharmacy/licences` *(AUD-DB-07)* | List own drug licences | `owner` / `admin` | Active membership | Paginated own licences | No |
| `GET /api/v1/pharmacy/pharmacists` *(AUD-DB-07)* | List own pharmacist assignments & history | `owner` / `admin` | Active membership | Includes `effective_from`/`effective_to` (own store only) | No |
| `POST /api/v1/pharmacy/onboarding` `(SA)` | Submit initial onboarding | `owner` / `admin` | Creates/updates own draft | Mandatory profile, licence, pharmacist, attestation; sets `pending_review` | **Yes** |
| `PATCH /api/v1/pharmacy/profile` `(SA)` | Edit profile details | `owner` / `admin` | Active membership | Non-legal fields update & revalidate; legal name/address edits trigger `re_verification_required` | **Yes** |
| `POST /api/v1/pharmacy/licences` `(SA)` | Add/update drug licence | `owner` / `admin` | Active membership | `form_type`, `licence_number`, dates, private `document_id`; flags duplicates for admin | **Yes** |
| `POST /api/v1/pharmacy/pharmacists` `(SA)` | Add/replace pharmacist | `owner` / `admin` | Active membership | Tenant-owned row (`AUD-DB-04`); photo uploads to **`private_docs`** (`AUD-SEC-01`); closes prior assignment via `effective_to` | **Yes** |
| `POST /api/v1/pharmacy/medicines` `(SA)` | Add/edit pharmacy medicine | `owner` / `admin` | Active membership | Neutral fields only; optional hospital PTR/PTC only if feature flag ON | Yes |
| `DELETE /api/v1/pharmacy/medicines/:id` *(AUD-DB-07)* | Archive own medicine listing (soft delete) | `owner` / `admin` | Active membership + composite `pharmacy_id` check | Sets `is_active = false`; historical snapshots untouched | Yes |
| `GET /api/v1/pharmacy/documents/:id/signed-url` *(AUD-DB-07)* | View own private document | `owner` / `admin` | Active membership + doc belongs to own `pharmacy_id` | Generates **≤300s signed URL** | **Yes** |
| `PUT /api/v1/pharmacy/stock/draft` `(SA)` | Save draft stock changes | `owner` / `admin` | Active membership | Batch ≤200 items; enum status, non-negative qty | No (draft) |
| `POST /api/v1/pharmacy/stock/publish` `(SA)` | **Atomic publish snapshot** | `owner` / `admin` | Active membership + `approved_active` | Single DB transaction creates snapshot + updates `last_stock_published_at` + revalidates public page | **Yes** |
| `GET /api/v1/pharmacy/stock/history` | List past snapshots | `owner` / `admin` | Active membership | Paginated | No |
| `GET /api/v1/pharmacy/qr` | Download PNG/SVG QR | `owner` / `admin` | Active membership | Points to canonical `/pharmacies/[slug]` | No |
| `POST /api/v1/pharmacy/documents/upload-url` | Request upload target | `owner` / `admin` | Active membership | Validates MIME + ≤5 MB; forces path `<pharmacy_id>/<uuid>.<ext>` | **Yes** |
| `POST /api/v1/pharmacy/requests/ownership-transfer` | Request owner transfer | `owner` | Active `owner` | Proof doc + incoming email; queued for Super Admin | **Yes** |
| `POST /api/v1/pharmacy/requests/status` | Request pause / closure | `owner` | Active `owner` | `temporarily_unpublished` or `permanently_closed` | **Yes** |
| `GET /api/v1/pharmacy/activity` | Own pharmacy activity log | `owner` / `admin` | Active membership | Paginated, own `pharmacy_id` only | No |

---

## 4. Super Admin Endpoints *(`super_admin` + Mandatory TOTP MFA in Prod)*

| Method & Endpoint | Purpose | Role | Validation & Side Effects | Audit? |
| :--- | :--- | :--- | :--- | :---: |
| `GET /api/v1/admin/overview` | KPI metrics | `super_admin` / `support_reviewer` | Pending, active, suspended, expiring, overdue stock (>7d), conflicts | No |
| `GET /api/v1/admin/applications` | Review queue | `super_admin` / `support_reviewer` | Filter by status/type, paginated | No |
| `POST /api/v1/admin/applications/:id/decision` | Approve / reject / request changes | `super_admin` | Mandatory reason on reject/correction; blocks approve if licence overdue/missing | **Yes** |
| `GET /api/v1/admin/users` *(AUD-DB-07)* | List platform users & roles | `super_admin` | Paginated; never exposes password hashes/tokens | No |
| `GET /api/v1/admin/pharmacies/:id` *(AUD-DB-07)* | Full pharmacy review detail | `super_admin` / `support_reviewer` | Profile, licences, pharmacist assignments, snapshots | **Yes** (if viewing PII/docs) |
| `GET /api/v1/admin/conflicts` *(AUD-DB-07)* | Duplicate licence & ghost-UPPC queue | `super_admin` / `support_reviewer` | Flagged conflicts (internal admin view only; never leaks across pharmacies!) | No |
| `POST /api/v1/admin/licences/:id/verify` | Verify licence & dates | `super_admin` *(reviewer recommend only — `AUD-SEC-04`)* | Status enum + note | **Yes** |
| `POST /api/v1/admin/pharmacists/:id/verify` | Verify pharmacist assignment & promote photo | `super_admin` *(reviewer recommend only — `AUD-SEC-04`)* | Verifies lawful-basis record + promotes photo from `private_docs` → `public_media` (`AUD-SEC-01`) | **Yes** |
| `GET /api/v1/admin/documents/:id/signed-url` | Generate ≤5-min private URL | `super_admin` / `support_reviewer` | Validates doc exists; **300s expiry** | **Yes** |
| `POST /api/v1/admin/pharmacies/:id/suspend` | Suspend pharmacy | `super_admin` | Mandatory reason; immediate revalidation | **Yes** |
| `POST /api/v1/admin/pharmacies/:id/reactivate` *(AUD-DB-07)* | Reactivate suspended pharmacy | `super_admin` | Mandatory reason; checks licence/pharmacist status; immediate revalidation | **Yes** |
| `POST /api/v1/admin/ownership-transfers/:id/approve` | Execute owner handover | `super_admin` | Revokes old owner membership; grants new owner; logs both IDs | **Yes** |
| `POST /api/v1/admin/categories` | Manage medicine categories | `super_admin` | Unique slug, name | **Yes** |
| `GET /api/v1/admin/stock-monitoring` | Stale stock (>7d) monitor | `super_admin` / `support_reviewer` | Filter fresh/overdue/never-published | No |
| `PATCH /api/v1/admin/complaints/:id` | Triage/resolve complaint | `super_admin` / `support_reviewer` | Status transition + resolution note | **Yes** |
| `PATCH /api/v1/admin/privacy-requests/:id` | Process DPDP request | `super_admin` | Export package or erase/anonymize with legal-hold check | **Yes** |
| `POST /api/v1/admin/users/:id/roles` | Grant/revoke global role | `super_admin` | Prevents removing **last** active `super_admin` | **Yes** |
| `PATCH /api/v1/admin/settings` | Update `platform_settings` | `super_admin` | Allowlisted keys (`stale_stock_days`, flags, banners) | **Yes** |
| `GET /api/v1/admin/audit-logs` | Read-only immutable logs | `super_admin` | Filter by actor, pharmacy, action, date; paginated | **Yes** (on export / download — `AUD-SEC-03`) |
