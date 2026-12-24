# Pharmacy Onboarding Workflow — PharmaSite (Phase 2D)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2D.0 — Planning Only  
**Date:** December 24, 2026  

> **Regulatory Disclaimer:** Platform approval by a PharmaSite `super_admin` confirms only that the submitted application and documents passed internal platform completeness checks. It does **NOT** constitute government approval, UP FSDA endorsement, or legal authorization to operate a pharmacy.

---

## 1. Onboarding Lifecycle & Statuses (`public.pharmacy_status`)

1. **`draft`**: Verified user initiates a pharmacy draft (`pharmacies` row created with `status = 'draft'` + `pharmacy_memberships` row with `member_role = 'owner'`, `is_active = true`). Not visible publicly.
2. **`pending_review`**: Applicant submits complete profile, at least one Drug Licence (`form_20`/`form_21`/`form_20b`/`form_21b`/`other`) with `private_docs` scan, and attestation. Creates a `pharmacy_applications` row (`application_type = 'initial_onboarding'`, `status = 'pending_review'`, `payload_snapshot` JSON).
3. **`needs_correction`**: `super_admin` returns the application with a mandatory `decision_note` explaining required fixes. Applicant edits draft/licences/documents and resubmits (`-> pending_review`).
4. **`approved_active`**: `super_admin` verifies the licence(s) (`verification_status = 'verified'`), optionally promotes approved storefront image to `public_media`, and approves the application. Pharmacy becomes eligible for curated `public_pharmacy_profiles` visibility.
5. **`rejected`**: `super_admin` rejects the application with a mandatory `decision_note`. Pharmacy remains non-public.
6. **`re_verification_required`**: Triggered when an `approved_active` pharmacy requests changes to core legal identity (`legal_name`, `address_line`, `district`, `city`, `pincode`) or submits an `ownership_transfer` / licence replacement.
7. **`suspended` / `temporarily_unpublished` / `permanently_closed`**: Post-approval lifecycle states controlled by `super_admin` (with owner-requested pause/closure workflows).

---

## 2. Valid Status Transitions & Actors

| From Status | To Status | Permitted Actor | Required Conditions | Audit Event |
| :--- | :--- | :--- | :--- | :--- |
| *(none)* | `draft` | Verified authenticated user (`requireVerifiedUser`) | Valid initial profile fields + unique slug | `pharmacy.draft.created` |
| `draft` | `pending_review` | `owner` or `admin` of `pharmacy_id` | Complete profile + ≥1 `pharmacy_licences` with `private_docs` scan | `pharmacy.application.submitted` |
| `pending_review` | `needs_correction` | `super_admin` only | Mandatory `decision_note` | `pharmacy.application.correction_requested` |
| `needs_correction` | `pending_review` | `owner` or `admin` of `pharmacy_id` | Updated `payload_snapshot` + valid licence/docs | `pharmacy.application.resubmitted` |
| `pending_review` | `approved_active` | `super_admin` only | ≥1 `verified` current licence; no unresolved blocking errors | `pharmacy.application.approved` |
| `pending_review` | `rejected` | `super_admin` only | Mandatory `decision_note` | `pharmacy.application.rejected` |
| `approved_active` | `re_verification_required` | `owner` (via legal-edit request) or `super_admin` | New `pharmacy_applications` (`application_type = 're_verification'`) | `pharmacy.reverification.requested` |
| `re_verification_required` | `approved_active` | `super_admin` only | Updated licence/profile verified | `pharmacy.reverification.approved` |

> **`support_reviewer` Boundary:** `support_reviewer` can inspect pending applications and signed document URLs (≤300s) and add internal recommendation notes, but **cannot** execute `approved_active`, `rejected`, or `needs_correction` transitions (`403 FORBIDDEN`).

---

## 3. Duplicate Handling & Resubmission
- **Duplicate Slug:** `pharmacies.slug` has a `UNIQUE` constraint (plus `pharmacy_slug_history.old_slug`). Server returns `409 SLUG_CONFLICT` with a clear message.
- **Duplicate Licence Number:** `idx_pharmacy_licences_number_lower` is intentionally **non-unique** so duplicate licence numbers do not crash submission, but server-side review flags matching `lower(licence_number)` across other pharmacies for `super_admin` investigation (never leaking Pharmacy B's details to Pharmacy A).
- **Resubmission:** Editing and resubmitting from `needs_correction` inserts a new `pharmacy_applications` row (preserving full submission history) and sets `pharmacies.status = 'pending_review'`.

---

## 4. Notification & Email Dependencies
- In local development (`Phase 2D`), status transitions are recorded in `pharmacy_applications` and `audit_logs` and surfaced in the `/pharmacy` and `/admin` UI.
- Production email notifications on approval/correction/rejection depend on configuring a production transactional SMTP provider (same external dependency tracked in Phase 2C).
