# Pharmacy Role & Permission Matrix — PharmaSite (Phase 2D)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2D.0 — Planning Only  
**Date:** December 24, 2026  

> **Database Role Names:** Global roles (`public.global_role`): `super_admin`, `support_reviewer`. Pharmacy roles (`public.pharmacy_member_role`): `owner`, `admin`, `staff`.

---

## 1. Action-Level Permission Matrix

| Action | Visitor | Applicant (Verified, 0 memberships) | `staff` | `admin` | `owner` | `support_reviewer` | `super_admin` | Required Status & RLS/Server Rule | Audit Event |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| View `public_pharmacy_profiles` | Allow | Allow | Allow | Allow | Allow | Allow | Allow | `approved_active` (or neutral `suspended`/`permanently_closed`) | No |
| Create pharmacy draft (`POST /api/v1/pharmacy/onboarding`) | Deny | **Allow** | Deny *(unless creating 2nd store)* | Allow *(new store)* | Allow *(new store)* | Deny | Deny | Verified email + active profile; server creates `draft` + `owner` membership | `pharmacy.draft.created` |
| Read own pharmacy profile, licences & applications | Deny | Deny | Allow | Allow | Allow | Allow *(review queue)* | Allow | `is_pharmacy_member(pharmacy_id)` OR `is_reviewer_or_admin()` | No *(admin doc views logged)* |
| Edit non-legal profile fields (`display_name`, `public_phone`, `public_email`, `operating_hours`) | Deny | Deny | **Deny** | Allow | Allow | Deny | Allow *(override)* | `status NOT IN ('suspended','permanently_closed','rejected')`; column-level `UPDATE` + `requirePharmacyMembership(['owner','admin'])` | `pharmacy.profile.updated` |
| Edit core legal identity (`legal_name`, `address_line`, `district`, `city`, `pincode`) | Deny | Deny | Deny | Allow *(only in `draft`/`needs_correction`)* | Allow *(in `draft`/`needs_correction`; post-approval requests `re_verification`)* | Deny | Allow | Post-approval legal edits trigger `re_verification_required` | `pharmacy.reverification.requested` |
| Upload pending document to `private_docs` | Deny | Deny | **Deny** | Allow | Allow | Deny | Deny | `private_docs/<pharmacy_id>/<uuid>.<ext>`, magic-byte check, `documents_insert_private_pending_only` | `document.uploaded` |
| Add pending `pharmacy_licences` row | Deny | Deny | **Deny** | Allow | Allow | Deny | Deny | `verification_status = 'pending'`, composite FK `fk_licences_document_same_pharmacy` | `licence.submitted` |
| Generate signed URL for `private_docs` (≤300s) | Deny | Deny | **Deny** | Allow *(own store)* | Allow *(own store)* | Allow *(review queue)* | Allow | `is_pharmacy_member(['owner','admin'])` OR `is_reviewer_or_admin()` | `document.signed_url.issued` |
| Submit / resubmit onboarding application | Deny | Deny | **Deny** | Allow | Allow | Deny | Deny | `status IN ('draft','needs_correction')` -> `pending_review` | `pharmacy.application.submitted` |
| Add internal review recommendation note | Deny | Deny | Deny | Deny | Deny | **Allow** | Allow | Recommendation only; does NOT change `status` | `application.note.added` |
| Approve / reject / request correction on application | Deny | Deny | Deny | Deny | Deny | **Deny** (`403`) | **Allow** | `requireGlobalRole('super_admin')` | `pharmacy.application.*` |
| Verify `pharmacy_licences` (`verified` / `needs_correction`) | Deny | Deny | Deny | Deny | Deny | **Deny** (`403`) | **Allow** | `requireGlobalRole('super_admin')` | `licence.verified` |
| Promote storefront image (`private_docs` -> `public_media`) | Deny | Deny | Deny | Deny | Deny | **Deny** (`403`) | **Allow** | Server-side `createSupabaseAdminClient()` only (`AUD-SEC-01`) | `document.promoted_public` |

---

## 2. Mandatory Adversarial Scenarios (Planned Tests)
1. Cross-tenant `pharmacyId` in query/body/path → `403 FORBIDDEN`.
2. Guessed `documentId` belonging to Pharmacy B on `/signed-url` → `403` / `404` (never leaks existence or URL).
3. Forged `user_metadata.role = 'super_admin'` → ignored; `403 FORBIDDEN`.
4. Revoked (`effective_to IS NOT NULL`) or inactive (`is_active = false`) membership → `403 FORBIDDEN`.
5. Direct PostgREST `PATCH` to `pharmacies.status` or `pharmacy_licences.verification_status` → rejected by PostgreSQL column-level privileges (`42501`).
6. Direct client upload to `public_media` → rejected by Storage RLS.
7. `support_reviewer` calling `/api/v1/admin/applications/[id]/decision` → `403 FORBIDDEN`.
