# Pharmacy & Admin UI Implementation Plan — PharmaSite (Phase 2D)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2D.0 — Planning Only  
**Date:** December 24, 2026  

---

## 1. Design Identity & Accessibility Rules
- Preserve the existing warm white, forest green (`hsl(160 84% 28%)`), sage, and charcoal editorial healthcare identity.
- Accessible `<label htmlFor>`, `aria-invalid`, `aria-describedby`, keyboard navigation, clear loading/empty/error states, and zero fake success messages.

---

## 2. Applicant & Pharmacy UI (`/pharmacy/*`)
1. **`/pharmacy` (Overview & Onboarding Entry):**
   - **0 Memberships:** Shows onboarding CTA (`Start Pharmacy Onboarding`) linking to `/pharmacy/onboarding`.
   - **Draft / Needs Correction:** Shows checklist (Profile Details, Drug Licence & Scan, Storefront Image optional, Submit Application) and any `decision_note` returned by Super Admin.
   - **Pending Review:** Read-only submitted status banner (`Submitted for Platform Review`).
   - **Approved Active:** Summary cards for Profile Completion, Verification Status, and quick links to Profile & Documents.
2. **`/pharmacy/onboarding`:** Multi-section accessible form (Create Draft -> Upload Licence Scan -> Add Licence Details -> Optional Storefront Image -> Attestation & Submit).
3. **`/pharmacy/profile`:** Edit non-legal profile fields (`display_name`, `public_phone`, `public_email`, `operating_hours`); legal identity fields locked after approval with a `Request Legal Identity Change (Re-verification)` flow for `owner`.
4. **`/pharmacy/documents` (or `/pharmacy/licences`):** Upload private licence/supporting documents (`≤5 MiB`), view verification status (`pending`, `verified`, `needs_correction`), and open ≤5-min signed preview links.

---

## 3. Super Admin & Reviewer UI (`/admin/*`)
1. **`/admin/applications`:** Filterable queue (`pending_review`, `needs_correction`, `re_verification_required`, `approved_active`, `rejected`).
2. **`/admin/applications/[id]`:** Side-by-side view of submitted `payload_snapshot`, current pharmacy fields, duplicate-licence warning flag (if any), private document signed-URL viewer, licence verification controls, and Super Admin decision panel (`Approve`, `Request Corrections`, `Reject` with mandatory `decision_note`).
   - `support_reviewer` sees read-only review details and signed URLs (decision buttons hidden server-side and blocked by API `403`).
3. **Carry-Forward Guard Fix (`AUTH-AUD-09`, `AUTH-AUD-10`):** Every nested `/pharmacy/*` page calls `requirePharmacyMembership()` (or `requireVerifiedUser()` on `/pharmacy/onboarding`) with safe `401 -> redirect` and `403 -> <ForbiddenView />` handling.
