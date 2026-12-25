# Phase 2F.3.2.0 — Pharmacy Overview & Applications API Readiness Audit

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Committed HEAD:** `main` at `78d13d3324e496579ee0f8f7379385e7fca20d1d`  
**Phase:** 2F.3.2.0 — Readiness Audit *(Read-Only; zero code, SQL, or config changes)*  
**Verdict:** **`READY`**  
**Date:** December 24, 2026  

---

## 1. Existing Implementation Inventory

- **Account & Auth Foundation:** `GET`/`PATCH /api/v1/account/me` (`account.service.ts`), `requireAuthenticatedUser()`, `requireVerifiedUser()`, `requirePharmacyMembership(allowedRoles, targetPharmacyId)` (`src/lib/auth/guards.ts`), and `getActivePharmacyMemberships()` (`src/services/auth/session.service.ts`).
- **Existing Pharmacy Routes:** `onboarding/draft`, `onboarding/submit`, `profile`, `reverification`, `documents`, `documents/upload`, `documents/[id]/signed-url`.
- **Shared Helpers:** `computeProfileCompletion()` (`src/lib/validation/profile.ts`), `paginationSchema` & `uuidSchema` (`src/lib/validation/common.ts`), `errorResponse()` / `handleApiError()` / `methodNotAllowedResponse()` (`src/lib/http/errors.ts`), and `enforceAuthRateLimit()` (`src/lib/security/rate-limit.ts`).

---

## 2. Database, RLS & Grant Analysis (Verified from Migrations)

| Table | `anon` | `authenticated` `SELECT` | RLS Policy (`authenticated`) | Sufficient for 2F.3.2? |
| :--- | :--- | :--- | :--- | :--- |
| `pharmacies` (`000003`) | None | `SELECT` | `app_internal.is_pharmacy_member(id) OR app_internal.is_reviewer_or_admin()` | **Yes** (no `admin` client needed) |
| `pharmacy_applications` (`000005`) | None | `SELECT` | `app_internal.is_pharmacy_member(pharmacy_id) OR app_internal.is_reviewer_or_admin()` | **Yes** |
| `pharmacy_licences` (`000005`) | None | `SELECT` | `app_internal.is_pharmacy_member(pharmacy_id) OR app_internal.is_reviewer_or_admin()` | **Yes** |
| `pharmacy_pharmacist_assignments` (`000006`) | None | `SELECT` | `app_internal.is_pharmacy_member(pharmacy_id) OR app_internal.is_reviewer_or_admin()` | **Yes** |
| `documents` (`000004`) | None | `SELECT` | `(app_internal.is_pharmacy_member(pharmacy_id) AND is_deleted = false) OR app_internal.is_reviewer_or_admin()` | **Yes** |

Both `GET /api/v1/pharmacy/overview` and `GET /api/v1/pharmacy/applications` can execute **100% through `createSupabaseServerClient()` (`authenticated` role + RLS)** with **zero service-role (`createSupabaseAdminClient()`) access**.

---

## 3. Proposed Endpoint Contracts

*(Both endpoints use `dynamic = 'force-dynamic'`, `revalidate = 0`, `NO_STORE_SECURITY_HEADERS`, `X-Request-Id`, `pharmacy_read` rate limit `60` req / `60s` per IP, and `methodNotAllowedResponse('GET', NO_STORE_SECURITY_HEADERS)` for `POST`/`PUT`/`PATCH`/`DELETE`.)*

### A. `GET /api/v1/pharmacy/overview`
- **Auth & Roles:** `requirePharmacyMembership(['owner', 'admin', 'staff'], validatedPharmacyId)` (enforces verified email, active user profile, and active membership).
- **Query Params:** Optional `pharmacyId` (`uuidSchema`; required when user has `>1` active membership). Unknown query keys rejected (`400 UNSUPPORTED_FILTER`).
- **Response (`200`):**
  ```json
  {
    "pharmacy": {
      "id": "uuid",
      "slug": "string",
      "displayName": "string",
      "legalName": "string",
      "pharmacyType": "retail | hospital",
      "status": "pharmacy_status",
      "hasStorefrontImage": false,
      "lastStockPublishedAt": "iso8601 | null",
      "updatedAt": "iso8601"
    },
    "membership": { "pharmacyId": "uuid", "memberRole": "owner | admin | staff" },
    "profileCompletion": { "percentage": 0, "completedFields": [], "missingFields": [] },
    "counts": {
      "documents": 0,
      "licences": { "total": 0, "verified": 0, "pending": 0 },
      "pharmacists": { "total": 0, "verified": 0, "pending": 0 },
      "applications": { "total": 0, "pendingReview": 0 }
    },
    "latestApplication": {
      "id": "uuid",
      "applicationType": "application_type",
      "status": "pharmacy_status",
      "submittedAt": "iso8601",
      "reviewedAt": "iso8601 | null",
      "decisionNote": "string | null"
    }
  }
  ```
- **Excluded:** Private Storage `object_path`s, `storefront_image_doc_id`, `submitted_by`/`reviewed_by` UUIDs, `payload_snapshot`, `documents.review_note`, and other tenants' data.

### B. `GET /api/v1/pharmacy/applications`
- **Auth & Roles:** `requirePharmacyMembership(['owner', 'admin'], validatedPharmacyId)` (`staff` denied `403`).
- **Query Params:** Optional `pharmacyId` (`uuidSchema`), optional `status` (`PHARMACY_STATUSES`), `page` (`>= 1`, default `1`), `pageSize` (`1..50`, default `20`). Unknown query keys rejected (`400 UNSUPPORTED_FILTER`).
- **Response (`200`):** Canonical paginated list (`api-contract-standards.md`):
  ```json
  {
    "items": [
      {
        "id": "uuid",
        "pharmacyId": "uuid",
        "applicationType": "initial_onboarding | re_verification",
        "status": "pharmacy_status",
        "submittedAt": "iso8601",
        "reviewedAt": "iso8601 | null",
        "decisionNote": "string | null"
      }
    ],
    "pagination": { "page": 1, "pageSize": 20, "total": 0, "totalPages": 0 }
  }
  ```
- **Excluded:** `submitted_by` UUID, `reviewed_by` UUID, `payload_snapshot`, internal reviewer moderation notes, and other tenants' applications.

---

## 4. Authorization Matrix

| Role / State | `GET /pharmacy/overview` | `GET /pharmacy/applications` |
| --- | :---: | :---: |
| Unauthenticated | `401 UNAUTHENTICATED` | `401 UNAUTHENTICATED` |
| Disabled / Missing Profile / Unverified Email | `403` | `403` |
| Auth user with `0` memberships | `403 FORBIDDEN` | `403 FORBIDDEN` |
| `>1` active memberships without `pharmacyId` | `403 FORBIDDEN` | `403 FORBIDDEN` |
| Wrong / inactive `pharmacyId` (IDOR) | `403 FORBIDDEN` | `403 FORBIDDEN` |
| Pharmacy `staff` (active member) | **`200` Allow** | `403 FORBIDDEN` |
| Pharmacy `owner` / `admin` (active member) | **`200` Allow** | **`200` Allow** |
| `super_admin` / `support_reviewer` (non-member) | `403 FORBIDDEN` (use `/admin`) | `403 FORBIDDEN` (use `/admin`) |

---

## 5. Threat Model & Security Risks

- **Multi-Pharmacy Ambiguity:** `requirePharmacyMembership()` returns `undefined` when `memberships.length > 1` and `targetPharmacyId` is omitted, rejecting with `403 FORBIDDEN` (never picks an arbitrary store).
- **Cross-Tenant IDOR:** `requirePharmacyMembership()` validates active membership on `pharmacyId`, and `createSupabaseServerClient()` enforces PostgreSQL RLS on every query.
- **Data Minimization:** `overview` uses count/narrow projections; `applications` omits `submitted_by`, `reviewed_by`, and `payload_snapshot`.
- **Rate Limit & Fail-Closed Production:** `pharmacy_read` (`60/min/IP`) enforces `429` locally and `503 RATE_LIMITER_UNAVAILABLE` in production if Upstash is unavailable.

---

## 6. Implementation File Plan

- **Modify:** `src/lib/security/rate-limit.ts` (add `pharmacy_read`).
- **Create:**
  - `src/lib/validation/pharmacy-overview.ts` (strict query parsers for `overview` and `applications`).
  - `src/services/pharmacy/overview.service.ts` (`getPharmacyOverview`, `listPharmacyApplications`).
  - `src/app/api/v1/pharmacy/overview/route.ts` (`GET` + `405`).
  - `src/app/api/v1/pharmacy/applications/route.ts` (`GET` + `405`).
  - `scripts/test-pharmacy-overview-unit.mjs` and `scripts/test-pharmacy-overview-integration.mjs`.

---

## 7. Unit, Integration & Regression Test Plan

- **Unit Tests:** Query-param validation (`pharmacyId`, `status`, `page`, `pageSize > 50`, unknown params -> `400`), `405` handlers, role/membership guards (`staff` allowed on `overview`, denied on `applications`; `>1` membership without `pharmacyId` -> `403`), response field allowlists, and `pharmacy_read` rate-limit / prod `503` fail-closed behavior.
- **Integration Tests (`next start` + `127.0.0.1:55321`):** `401`, `403` (`0` memberships, `>1` without `pharmacyId`, cross-tenant IDOR, `staff` on `applications`, disabled account), `400` malformed `pharmacyId`/`status`/`pageSize`, `200` empty applications & out-of-range page, `200` `status` filter & pagination, `405` (`POST`/`PUT`/`PATCH`/`DELETE`), `NO_STORE_SECURITY_HEADERS` + `X-Request-Id`, and `429` rate limiting.
- **Regression Caveat:** The unrelated `scripts/test-public-storefront-integration.mjs` failure (`503 !== 200` at line 224) remains documented and unresolved; full regression success will not be falsely claimed.

---

## 8. Dependencies, Blockers & Acceptance Criteria

- **Dependencies / Blockers:** Zero SQL migrations or new packages required. Existing `test-public-storefront-integration.mjs` (`503 !== 200`) is an unrelated pre-existing caveat, not a blocker for Phase 2F.3.2.
- **Acceptance Criteria:** All unit/integration tests for `overview` and `applications` pass; `format:check`, `lint`, `typecheck`, `next build`, `validate-migrations.mjs`, and pgTAP (`44/44`) pass; zero service-role usage in the new service.

---

### Readiness Verdict
**`READY`** — Ready to begin **Phase 2F.3.2** implementation upon explicit user approval.
