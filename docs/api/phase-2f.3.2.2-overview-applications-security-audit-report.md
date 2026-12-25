# Phase 2F.3.2.2 — Independent Security Audit Report: Pharmacy Overview & Applications APIs

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Branch / Committed HEAD:** `main` at `78d13d3324e496579ee0f8f7379385e7fca20d1d`  
**Audit Mode:** Strictly Read-Only *(zero code, migration, test, or env edits)*  
**Verdict:** **`PASS`**  
**Date:** December 25, 2026  

---

## 1. Exact Files & Functions Inspected

- `src/app/api/v1/pharmacy/overview/route.ts` (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`)
- `src/app/api/v1/pharmacy/applications/route.ts` (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`)
- `src/services/pharmacy/overview.service.ts` (`getPharmacyOverview`, `listPharmacyApplications`, `defaultFetchOverviewData`, `defaultFetchApplications`, `summarizeVerificationStatuses`)
- `src/lib/validation/pharmacy-overview.ts` (`parsePharmacyOverviewQuery`, `parsePharmacyApplicationsQuery`, `extractAllowedParams`)
- `src/lib/validation/profile.ts` (`computeProfileCompletion`)
- `src/lib/validation/common.ts` (`uuidSchema`, `paginationSchema`)
- `src/lib/auth/guards.ts` (`requireAuthenticatedUser`, `requireVerifiedUser`, `requirePharmacyMembership`)
- `src/lib/security/rate-limit.ts` (`pharmacy_read` bucket)
- `src/lib/http/errors.ts` (`errorResponse`, `handleApiError`, `methodNotAllowedResponse`, `NO_STORE_SECURITY_HEADERS`)
- `scripts/test-pharmacy-overview-unit.mjs` & `scripts/test-pharmacy-overview-integration.mjs`

---

## 2. Threat Model & Attack Scenarios Considered

| Attack Scenario | Mitigation Verified | Evidence |
| :--- | :--- | :--- |
| **Unauthenticated / Disabled Account Access** | `requirePharmacyMembership()` -> `requireVerifiedUser()` -> `requireAuthenticatedUser()` rejects `401` / `403 ACCOUNT_DISABLED` | Live HTTP integration (`test-pharmacy-overview-integration.mjs`) |
| **Multi-Pharmacy Ambiguity** | `requirePharmacyMembership()` rejects `403 FORBIDDEN` when `memberships.length > 1` and `pharmacyId` is omitted | Unit + live HTTP integration |
| **Cross-Tenant IDOR (`?pharmacyId=<other>`)** | `requirePharmacyMembership()` checks active membership on `pharmacyId`; every query in `overview.service.ts` adds `.eq('id'/'pharmacy_id', context.pharmacyId)` **and** uses `createSupabaseServerClient()` (RLS enforced) | Code inspection + live HTTP integration |
| **Role Escalation (`staff` reading `/applications`)** | `/overview` allows `['owner','admin','staff']`; `/applications` restricts to `['owner','admin']` (`staff` -> `403`) | Live HTTP integration |
| **Sensitive Data / Path / Reviewer Leakage** | `overview` omits `storefront_image_doc_id` & `object_path`; `applications` omits `submitted_by`, `reviewed_by`, `payload_snapshot`, and internal moderation notes | Service projection + unit/integration assertions |
| **Service-Role Bypass** | Zero `createSupabaseAdminClient()` imports or calls in `overview.service.ts` or routes | Source inspection |
| **Unsupported Methods / Cache Leakage / Abuse** | `405 METHOD_NOT_ALLOWED` (`Allow: GET`), `NO_STORE_SECURITY_HEADERS`, `X-Request-Id`, `pharmacy_read` (`60/min/IP`, prod `503` fail-closed) | Unit (`5/5`) + live HTTP integration |

---

## 3. Ranked Findings

- **Critical / High / Medium / Low:** None.
- **`AUD-2F32-01` (Informational — Query Parsing Order):** `overview/route.ts` and `applications/route.ts` call `parsePharmacyOverviewQuery()` / `parsePharmacyApplicationsQuery()` before `requirePharmacyMembership()`, so an unauthenticated caller passing malformed query params receives `400` instead of `401` (matching existing `pharmacy/profile/route.ts` and `pharmacy/documents/route.ts`). No tenant data is disclosed.
  - *Optional Remediation:* Call `requireVerifiedUser()` before query parsing if strict `401`-first behavior on malformed queries is desired.
- **`AUD-2F32-02` (Informational — Unbounded `page` & Licence Count Scope):** `paginationSchema` in `src/lib/validation/common.ts` caps `pageSize <= 50` but has no upper bound on `page` (out-of-range pages safely return `items: []`), and `defaultFetchOverviewData()` counts all `pharmacy_licences` rows for the pharmacy without filtering `is_current = true`.
  - *Optional Remediation:* Consider adding a reasonable `.max(...)` on `page` or clarifying `is_current` semantics when implementing Phase 2F.3.3.

---

## 4. Tests Executed & Regression Caveat

- **Independently Executed in Audit:** `node --import ./scripts/register-test-hooks.mjs --test scripts/test-pharmacy-overview-unit.mjs` — **`5/5` PASS** (`0` failed, `0` skipped).
- **Phase 2F.3.2.1 Runtime Verification (Recorded & Observed on `127.0.0.1:55321` / `55322`):**
  - `scripts/test-pharmacy-overview-integration.mjs`: **`1/1` PASS**
  - Unit & Guard Suite (`9` files): **`38/38` PASS**
  - `supabase test db` (`01_rls_and_integrity_tests.sql`): **`44/44` PASS**
  - `test-account-integration.mjs` (`1/1`), `test-profile-and-concurrency.mjs` (`1/1`), `test-public-directory-integration.mjs` (`1/1`), `test-stock-concurrency.mjs` (`2/2`), `test-storage-http-api.mjs` (`6/6`) — all **PASS**.
  - `validate-migrations.mjs` (`15` migrations, `20/20` RLS), `format:check`, `lint`, `typecheck`, `npx next build --webpack` — all **PASS**.
- **Preserved Caveat:** Prior `scripts/test-public-storefront-integration.mjs` failure (`503 !== 200`) remains documented and unresolved.
- **Unverified Locally:** Live Upstash Redis REST, Vercel Edge runtime, and production Supabase execution.

---

## 5. Git Status & Non-Mutation Confirmation

- **Branch / `HEAD`:** `main` at `78d13d3324e496579ee0f8f7379385e7fca20d1d`.
- **Non-Mutation:** Zero application files, migrations, tests, configuration, or environment variables were modified; zero commits, pushes, deployments, or production Supabase operations occurred. All 6 pre-existing untracked files remain preserved.
- **Final Verdict:** **`PASS`** — Ready for Phase 2F.3.2 Git closure preparation upon explicit user approval.
