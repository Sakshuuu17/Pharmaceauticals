# Phase 2D.1 Implementation Report — Pharmacy Onboarding & Application Workflows

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Phase:** 2D.1 — Pharmacy Onboarding & Application Workflows  
**Date:** December 24, 2026  
**Overall Verdict:** **`PASS`** (Local Implementation & Verification)

---

## 1. Implemented Functionality
- **Onboarding Draft Creation & Editing:** Verified users (`requireVerifiedUser()`) create a `draft` pharmacy + `owner` `pharmacy_memberships` atomically in `createPharmacyDraft()`, with duplicate slug/history checks, duplicate active-application prevention, and compensating rollback on membership failure. Drafts can be edited only while `status IN ('draft', 'needs_correction')`.
- **Application Submission & Resubmission:** `submitPharmacyApplication()` enforces `assertOnboardingTransition` (`draft | needs_correction -> pending_review`), records `payload_snapshot` in `pharmacy_applications`, and locks the draft from further applicant edits until reviewed.
- **Super Admin Review & Self-Approval Prevention:** `decidePharmacyApplication()` requires `requireGlobalRole('super_admin')` (`support_reviewer` receives `403 FORBIDDEN`), blocks self-approval (`submitted_by === admin` or active membership on `pharmacy_id`), enforces `pending_review -> approved_active | needs_correction | rejected`, requires ≥5-char `decision_note` on corrections/rejections, and records strict `audit_logs` events.
- **Carry-Forward Guard Hardening (`AUTH-AUD-09`, `AUTH-AUD-10`):** Added `runPageGuard()` (`src/lib/auth/page-guards.ts`) and enforced `requirePharmacyMembership()` directly in `pharmacy/settings/page.tsx` and `pharmacy/page.tsx`.

---

## 2. Files Created & Modified

### Created
- `src/lib/validation/onboarding.ts`
- `src/lib/pharmacy/onboarding-state.ts`
- `src/lib/auth/page-guards.ts`
- `src/services/pharmacy/onboarding.service.ts`
- `src/app/api/v1/pharmacy/onboarding/draft/route.ts`
- `src/app/api/v1/pharmacy/onboarding/submit/route.ts`
- `src/app/api/v1/admin/applications/route.ts`
- `src/app/api/v1/admin/applications/[id]/route.ts`
- `src/app/api/v1/admin/applications/[id]/decision/route.ts`
- `src/components/pharmacy/onboarding-form.tsx`
- `src/app/(dashboard)/pharmacy/onboarding/page.tsx`
- `src/components/admin/application-decision-form.tsx`
- `src/app/(dashboard)/admin/applications/page.tsx`
- `src/app/(dashboard)/admin/applications/[id]/page.tsx`
- `scripts/test-onboarding-unit.mjs`
- `scripts/test-onboarding-integration.mjs`
- `docs/pharmacy-workflows/phase-2d.1-implementation-report.md`

### Modified
- `src/lib/security/rate-limit.ts` (added `onboarding_draft`, `onboarding_submit`, `admin_decision` rules)
- `src/app/(dashboard)/pharmacy/layout.tsx`, `src/app/(dashboard)/pharmacy/page.tsx`, `src/app/(dashboard)/pharmacy/settings/page.tsx`
- `src/app/(dashboard)/admin/layout.tsx`

---

## 3. APIs, Status Transitions & Audit Events
- **APIs:** `POST/PATCH /api/v1/pharmacy/onboarding/draft`, `POST /api/v1/pharmacy/onboarding/submit`, `GET /api/v1/admin/applications`, `GET /api/v1/admin/applications/[id]`, `POST /api/v1/admin/applications/[id]/decision`.
- **Transitions Enforced (`onboarding-state.ts`):**
  - Applicant (`owner` | `admin`): `draft -> pending_review`, `needs_correction -> pending_review`.
  - `super_admin`: `pending_review -> approved_active | needs_correction | rejected` (and `re_verification_required -> ...`).
- **Audit Events (`strict: true`):** `pharmacy.draft.created`, `pharmacy.draft.updated`, `pharmacy.application.submitted`, `pharmacy.application.resubmitted`, `pharmacy.application.correction_requested`, `pharmacy.application.approved`, `pharmacy.application.rejected`.

---

## 4. Test & Build Verification Results
- `npm run format:check`, `npm run lint`, `npm run typecheck`: **PASS** (`0`)
- `node --import ./scripts/register-test-hooks.mjs --test scripts/test-auth-unit.mjs`: **PASS** (`6/6`)
- `node --import ./scripts/register-test-hooks.mjs --test scripts/test-guards.mjs`: **PASS** (`4/4`)
- `node --import ./scripts/register-test-hooks.mjs --test scripts/test-onboarding-unit.mjs`: **PASS** (`2/2`)
- `node --test scripts/test-auth-integration.mjs scripts/test-onboarding-integration.mjs`: **PASS** (`7/7` test suites against `next start -p 3099` + local Supabase `55321` + Mailpit `55324`)
- `node scripts/test-storage-http-api.mjs`: **PASS** (`6/6` checks)
- `supabase test db`: **PASS** (`33/33` pgTAP assertions)
- `npx next build --webpack`: **PASS** (`0`; Turbopack default hits sandbox `connect EPERM 127.0.0.1`)
- Secret scan (`grep -rnE`): **PASS** (`0` secrets)

---

## 5. Deferred Work, Limitations & Phase 2D.2 Dependencies
- **Deferred to Phase 2D.2:** Full pharmacy profile editor (`display_name`, `public_phone`, `public_email`, `operating_hours`, post-approval `re_verification` request workflow).
- **Deferred to Phase 2D.3:** Document upload (`private_docs`, magic-byte validation `AUD-2B3-02`), licence scan attachment enforcement, signed URLs, and `public_media` promotion.
- **Database Changes:** None (zero migrations added or modified).
