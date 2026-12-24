# Phase 2D.1.1 — Independent Security & Functional Audit Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Audit Type:** Strictly Read-Only Independent Audit *(Zero source modifications; zero SQL changes; zero production access; zero commits/pushes)*  
**Date:** December 24, 2026  

---

## 1. Executive Verdict

**Verdict: `CONDITIONAL PASS`**

Phase 2D.1 implements secure server-side onboarding draft creation, membership assignment, lifecycle state transitions, Super Admin review with self-approval prevention, `support_reviewer` read-only enforcement, and strict audit logging, with **0 Critical and 0 High** findings. **1 Medium** finding (`ONB-AUD-01`: non-atomic multi-step writes / optimistic concurrency gap in `submitPharmacyApplication` and `decidePharmacyApplication`) and **3 Low** findings (`ONB-AUD-02`, `ONB-AUD-03`, `ONB-AUD-04`) are documented for remediation in Phase 2D.2 before formal Phase 2D closure.

---

## 2. Audit Scope
- **Inspected:** `src/lib/validation/onboarding.ts`, `src/lib/pharmacy/onboarding-state.ts`, `src/lib/auth/page-guards.ts`, `src/services/pharmacy/onboarding.service.ts`, `src/app/api/v1/pharmacy/onboarding/{draft,submit}/route.ts`, `src/app/api/v1/admin/applications/{route,[id]/route,[id]/decision/route}.ts`, `src/components/pharmacy/onboarding-form.tsx`, `src/components/admin/application-decision-form.tsx`, `src/app/(dashboard)/pharmacy/**`, `src/app/(dashboard)/admin/**`, `src/lib/security/rate-limit.ts`, and `scripts/test-onboarding-{unit,integration}.mjs`.
- **Executed Independently:** All unit, guard, integration, Storage HTTP API, pgTAP, format, lint, typecheck, secret scan, and Webpack production build checks against local Supabase (`127.0.0.1:55321`).

---

## 3. Repository Baseline
- **Branch:** `main` at `f836a8df005fe1ec5051a01cb00f4a5a4ff8cc30`.
- **Database Changes:** None (0 migrations modified or added).
- **Local Isolation:** Local Supabase (`55321`) and Mailpit (`55324`) isolated; production `flqlisjpwtfgykqnffrf.supabase.co` untouched.

---

## 4. Application Creation Audit
- `POST /api/v1/pharmacy/onboarding/draft` enforces `requireVerifiedUser()` and `createDraftSchema` (ignoring client-supplied `status` or `role` fields).
- Duplicate slug/history checks (`pharmacies.slug`, `pharmacy_slug_history.old_slug`) and duplicate active-application checks (`legal_name` + `pincode`) return `409`.
- `createPharmacyDraft` (`onboarding.service.ts:81-127`) inserts `pharmacies` (`status: 'draft'`) and `pharmacy_memberships` (`member_role: 'owner'`) with a compensating `delete()` if membership creation fails.

---

## 5. Lifecycle Transition Audit
- `src/lib/pharmacy/onboarding-state.ts` enforces `draft | needs_correction -> pending_review` for `applicant` and `pending_review | re_verification_required -> approved_active | needs_correction | rejected` for `super_admin`.
- Direct PostgREST `pharmacies.status` updates by applicants fail (`42501`), verified in `scripts/test-onboarding-integration.mjs`.
- See `ONB-AUD-01` below regarding concurrent submit/decision race windows.

---

## 6. Authorization Audit
- `POST /api/v1/admin/applications/[id]/decision` enforces `requireGlobalRole('super_admin')`; `support_reviewer` can `GET /api/v1/admin/applications` (`200`) but receives `403 FORBIDDEN` on `/decision`.
- Self-approval is blocked by checking both `application.submitted_by === adminContext.userId` and active `pharmacy_memberships` (`onboarding.service.ts:439-461`).
- `user_metadata.role` is ignored.

---

## 7. Tenant Isolation Audit
- `PATCH /draft` and `POST /submit` enforce `requirePharmacyMembership(['owner', 'admin'], pharmacyId)`.
- Cross-tenant `pharmacyId` manipulation returns `403 FORBIDDEN` at both API and `/pharmacy/onboarding?pharmacyId=...` page layers.
- Inactive memberships (`is_active = false`) are rejected (`403`).

---

## 8. Audit Logging Audit
- Every lifecycle action records `strict: true` events via `recordAuditEvent()` (`createSupabaseAdminClient()`), never exposing raw document contents or secrets.
- `audit_logs` remains non-insertable by `anon`/`authenticated`.

---

## 9. Rate Limiting Audit
- `src/lib/security/rate-limit.ts` adds `onboarding_draft` (10/hr), `onboarding_submit` (10/hr), and `admin_decision` (60/hr) using the existing fail-closed abstraction.
- Local testing uses `createLocalDevRateLimiter()`; production Upstash Redis + Vercel WAF (`OQ-06`) remains an open production dependency.

---

## 10. UI & Route Audit
- `AUTH-AUD-09` and `AUTH-AUD-10` addressed via `runPageGuard()` (`src/lib/auth/page-guards.ts`) and direct `requirePharmacyMembership()` in `pharmacy/settings/page.tsx` and `pharmacy/page.tsx`.
- Applicant and Admin UIs include explicit disclaimers that platform approval does not constitute government or UP FSDA regulatory approval.

---

## 11. Test Evidence (Executed During Audit)

| Check | Result |
| :--- | :--- |
| `npm run format:check`, `lint`, `typecheck` | **PASS** (`0`) |
| `scripts/test-auth-unit.mjs` | **PASS** (`6/6`) |
| `scripts/test-guards.mjs` | **PASS** (`4/4`) |
| `scripts/test-onboarding-unit.mjs` | **PASS** (`2/2`) |
| `scripts/test-auth-integration.mjs` + `scripts/test-onboarding-integration.mjs` | **PASS** (`7/7` suites) |
| `scripts/test-storage-http-api.mjs` | **PASS** (`6/6` checks) |
| `supabase test db` | **PASS** (`33/33` pgTAP assertions) |
| `npx next build --webpack` | **PASS** (`0`; Turbopack hits sandbox `EPERM 127.0.0.1`) |
| Secret scan (`grep -rnE`) | **PASS** (`0` secrets) |

---

## 12. Findings & Severity

### `ONB-AUD-01` — Non-Atomic Multi-Step Writes & Optimistic Concurrency Gap in `submitPharmacyApplication` and `decidePharmacyApplication` (**MEDIUM**)
- **Affected Files:** `src/services/pharmacy/onboarding.service.ts:276-303` (`submitPharmacyApplication`), `src/services/pharmacy/onboarding.service.ts:468-515` (`decidePharmacyApplication`)
- **Description:** `submitPharmacyApplication` inserts into `pharmacy_applications` and then updates `pharmacies.status` without `.in('status', ['draft', 'needs_correction'])` on the `UPDATE` filter or transaction rollback. Similarly, `decidePharmacyApplication` updates `pharmacy_applications` without `.eq('status', 'pending_review')` in the `UPDATE` filter before updating `pharmacies.status`.
- **Concrete Failure Scenario:** Two concurrent `POST /submit` or `POST /decision` requests can pass the initial `SELECT` check simultaneously, creating duplicate `pending_review` application rows or racing on decision updates.
- **Impact:** Medium — potential duplicate application rows or split state on concurrent double-submission/double-decision.
- **Required Remediation:** Add optimistic `.eq('status', ...)` / `.in('status', ...)` guards on the `UPDATE` queries (checking affected rows) and compensating cleanup (or an atomic DB RPC) in Phase 2D.2.
- **Blocks Phase 2D.2?** No (must be resolved before Phase 2D closure).

### `ONB-AUD-02` — `actorRole` Hardcoded to `'owner'` in `updatePharmacyDraft` and `submitPharmacyApplication` (**LOW**)
- **Affected File:** `src/services/pharmacy/onboarding.service.ts:219, 307`
- **Description:** `updatePharmacyDraft` and `submitPharmacyApplication` accept `AuthenticatedContext` and log `actorRole: 'owner'` even when invoked by a pharmacy `admin`.
- **Required Remediation:** Accept `PharmacyScopedContext` and pass `context.memberRole` in Phase 2D.2.

### `ONB-AUD-03` — Missing `uuidSchema` Guard Before `getAdminApplicationDetail(id)` in Page Component (**LOW**)
- **Affected File:** `src/app/(dashboard)/admin/applications/[id]/page.tsx:33`
- **Description:** Passing a non-UUID `[id]` param triggers a DB UUID syntax error caught as `404` instead of calling `notFound()` cleanly.
- **Required Remediation:** Validate `id` with `uuidSchema.safeParse(id)` and call `notFound()` in Phase 2D.2.

### `ONB-AUD-04` — Integration Test Gaps for Unverified `403`, `staff` `403`, and Audit-Failure Rollback (**LOW**)
- **Affected File:** `scripts/test-onboarding-integration.mjs`
- **Description:** `staff` role rejection on `/draft` & `/submit` and unverified applicant `403 EMAIL_NOT_VERIFIED` on `/draft` are covered in unit guard tests (`test-guards.mjs`) but not yet in `test-onboarding-integration.mjs`.
- **Required Remediation:** Add `staff` and unverified-user negative HTTP assertions in Phase 2D.2.

---

## 13. Production Dependencies
- Upstash Redis + Vercel WAF (`OQ-06`), production SMTP, mandatory TOTP MFA (`super_admin` / `support_reviewer`), and external legal/regulatory gates (`OQ-01`–`OQ-07`, `OQ-20`–`OQ-22`).

---

## 14. Phase 2D.1 Closure & Phase 2D.2 Readiness Recommendation
- **Phase 2D.1 Closure:** Conditionally acceptable as part of the local Phase 2D branch, with `ONB-AUD-01`–`04` tracked for remediation in Phase 2D.2 prior to final Phase 2D closure.
- **Phase 2D.2 Readiness:** **Safe to begin Phase 2D.2** (Pharmacy Profile Management) upon explicit user approval.
