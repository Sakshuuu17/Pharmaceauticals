# Phase 2D Readiness Report — Pharmacy Onboarding, Profile & Document Uploads

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8df005fe1ec5051a01cb00f4a5a4ff8cc30`)  
**Phase:** 2D.0 — Readiness & Planning (Planning Only — No Code or SQL Changes)  
**Date:** December 24, 2026  

---

## 1. Executive Verdict

**Verdict: `CONDITIONAL PASS`**

Phase 2D.1 (Pharmacy Onboarding & Application Workflows) is technically ready to begin locally against the isolated Phase 2B database (`pharmasite-local`) and Phase 2C authentication foundation. No SQL schema migrations are required for Phase 2D.1–2D.3 because the Phase 2B schema (`pharmacies`, `pharmacy_memberships`, `pharmacy_applications`, `pharmacy_licences`, `documents`, `audit_logs`, `private_docs`, `public_media`) already supports the required entities and RLS boundaries.

**Conditions & Open Gates:**
1. **Local-Only Implementation:** All Phase 2D work targets local Supabase (`127.0.0.1:55321`) only.
2. **External Business & Legal Decisions (`OQ-01`–`OQ-07`, `OQ-20`–`OQ-22`):** Unresolved regulatory and commercial decisions remain explicitly flagged as provisional defaults; **no legal compliance is claimed** and **no platform approval implies government/FSDA approval**.
3. **Carry-Forward Security Items:** `AUTH-AUD-09` (nested `/pharmacy/*` membership guards), `AUTH-AUD-10` (safe page-level `401`/`403` handling), `AUD-2B3-01` (explicit Storage HTTP error status assertions), and `AUD-2B3-02` (magic-byte upload validation) are scheduled into Phase 2D.1–2D.3.

---

## 2. Verified Baseline & Architecture Findings

### Database & RLS Realities (Inspected in `supabase/migrations/`)
1. **Server-Side Bootstrap Required for Onboarding:** `authenticated` has `SELECT` and column-restricted `UPDATE` (`display_name`, `public_phone`, `public_email`, `operating_hours`) on `public.pharmacies`, and **zero `INSERT` grants** on `pharmacies` or `pharmacy_memberships` (`20261224000003`). Creating a pharmacy draft + initial `owner` membership must execute in a verified server-side service (`createSupabaseAdminClient()`) after `requireVerifiedUser()`, never directly from the browser.
2. **Protected Workflow Columns (`AUD-2B-01`):** `pharmacies.status`, `pharmacies.legal_name`, `pharmacies.address_line`, `pharmacies.district`, `pharmacies.city`, `pharmacies.pincode`, `pharmacies.storefront_image_doc_id`, `pharmacy_applications.status`, and `pharmacy_licences.verification_status` cannot be mutated directly by `owner`/`admin`/`staff` via PostgREST. All status transitions, legal-identity change requests, and admin verifications must execute via validated server routes.
3. **Composite Tenant-Aware FKs (`AUD-DB-03`):** `pharmacies.storefront_image_doc_id` and `pharmacy_licences.document_id` reference `documents(pharmacy_id, id) ON DELETE RESTRICT`, enforcing same-pharmacy ownership at the database level.
4. **Storage Separation (`AUD-SEC-01`, `AUD-2B-07`):** Clients may upload only to `private_docs/<pharmacy_id>/<uuid>.<ext>`. `public_media` denies all client writes; only server-side promotion writes to `public_media` after Super Admin approval.

### Application & Auth Realities (Phase 2C)
- `requireAuthenticatedUser()`, `requireVerifiedUser()`, `requireGlobalRole()`, and `requirePharmacyMembership()` are implemented in `src/lib/auth/guards.ts`.
- Database roles are strictly `global_role` (`super_admin`, `support_reviewer`) and `pharmacy_member_role` (`owner`, `admin`, `staff`).
- `recordAuditEvent()` in `src/services/audit/audit.service.ts` supports `strict: true` for security-critical writes into `audit_logs`.

---

## 3. Summary of Phase 2D Planning Suite (`docs/pharmacy-workflows/`)
1. `phase-2d-readiness-report.md` (this report)
2. `pharmacy-onboarding-workflow.md`
3. `pharmacy-profile-data-specification.md`
4. `document-upload-and-verification-design.md`
5. `pharmacy-role-permission-matrix.md`
6. `pharmacy-api-implementation-plan.md`
7. `pharmacy-ui-implementation-plan.md`
8. `pharmacy-test-matrix.md`
9. `phase-2d-decision-and-dependency-register.md`
10. `phase-2d-implementation-roadmap.md`
11. `phase-2d-security-risk-register.md`
12. `phase-2d.0-planning-closure-report.md`
