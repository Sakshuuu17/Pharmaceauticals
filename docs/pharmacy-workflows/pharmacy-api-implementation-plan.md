# Pharmacy & Admin API Implementation Plan — PharmaSite (Phase 2D)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2D.0 — Planning Only  
**Date:** December 24, 2026  

Standard Error Envelope: `{ "error": { "code": "STRING", "message": "User-safe message" } }`.

---

## 1. Pharmacy Applicant & Management Endpoints

| Method & Route | Purpose | Auth & Role | Input Schema (Zod) | Output (`2xx`) | Rate Limit & Audit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST /api/v1/pharmacy/onboarding/draft` | Create initial `draft` pharmacy + `owner` membership | `requireVerifiedUser()` | `legalName`, `displayName`, `slug`, `pharmacyType`, `addressLine`, `district`, `city`, `pincode` | `201` `{ pharmacyId, slug, status: 'draft' }` | Rate-limited; `pharmacy.draft.created` (`strict: true`) |
| `POST /api/v1/pharmacy/onboarding/submit` | Submit or resubmit application (`pending_review`) | `requirePharmacyMembership(['owner','admin'], pharmacyId)` | `pharmacyId`, `attestationAccepted: z.literal(true)` | `200` `{ applicationId, status: 'pending_review' }` | Rate-limited; `pharmacy.application.submitted` |
| `GET /api/v1/pharmacy/profile?pharmacyId=...` | Read own pharmacy profile, licences, and latest application | `requirePharmacyMembership(['owner','admin','staff'], pharmacyId)` | `pharmacyId` (`uuidSchema`) | `200` `{ pharmacy, licences, latestApplication }` | Standard; No |
| `PATCH /api/v1/pharmacy/profile` | Update non-legal profile fields (or legal fields while `draft`/`needs_correction`) | `requirePharmacyMembership(['owner','admin'], pharmacyId)` | `pharmacyId`, `displayName?`, `publicPhone?`, `publicEmail?`, `operatingHours?`, legal fields if draft | `200` `{ pharmacy }` | Rate-limited; `pharmacy.profile.updated` |
| `POST /api/v1/pharmacy/reverification` | Request post-approval legal identity change | `requirePharmacyMembership(['owner'], pharmacyId)` | `pharmacyId`, updated legal fields, `reason` | `201` `{ applicationId, status: 're_verification_required' }` | Rate-limited; `pharmacy.reverification.requested` |
| `POST /api/v1/pharmacy/licences` | Attach pending licence record (`document_id` verified same pharmacy) | `requirePharmacyMembership(['owner','admin'], pharmacyId)` | `pharmacyId`, `formType`, `licenceNumber`, `licenceHolderName`, `issuedOn`, `retentionDueOn`, `documentId` | `201` `{ licence }` | Rate-limited; `licence.submitted` |
| `POST /api/v1/pharmacy/documents/upload` | Validate magic bytes/MIME/size, upload to `private_docs`, insert `documents` row | `requirePharmacyMembership(['owner','admin'], pharmacyId)` | `multipart/form-data`: `pharmacyId`, `docCategory`, `file` (≤5 MiB) | `201` `{ document }` | Rate-limited; `document.uploaded` (`strict: true`) |
| `GET /api/v1/pharmacy/documents/[id]/signed-url` | Issue ≤300s signed URL for own private doc | `requirePharmacyMembership(['owner','admin'], doc.pharmacyId)` | `id` (`uuidSchema`) | `200` `{ signedUrl, expiresIn: 300 }` | Rate-limited; `document.signed_url.issued` |

---

## 2. Admin & Reviewer Endpoints

| Method & Route | Purpose | Auth & Role | Input Schema (Zod) | Output (`2xx`) | Rate Limit & Audit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET /api/v1/admin/applications` | List paginated onboarding/reverification queue | `requireAnyGlobalRole(['super_admin','support_reviewer'])` | `status?`, `page`, `pageSize` | `200` `{ items, total }` | Standard; No |
| `GET /api/v1/admin/applications/[id]` | View application detail, pharmacy, licences, and private docs | `requireAnyGlobalRole(['super_admin','support_reviewer'])` | `id` (`uuidSchema`) | `200` `{ application, pharmacy, licences, documents }` | Standard; `admin.application.viewed` |
| `GET /api/v1/admin/documents/[id]/signed-url` | Issue ≤300s signed URL for review | `requireAnyGlobalRole(['super_admin','support_reviewer'])` | `id` (`uuidSchema`) | `200` `{ signedUrl, expiresIn: 300 }` | Standard; `document.signed_url.issued` |
| `POST /api/v1/admin/licences/[id]/verify` | Verify or request correction on a licence | **`requireGlobalRole('super_admin')`** | `status` (`verified` \| `needs_correction`), `note?` | `200` `{ licence }` | `licence.verified` (`strict: true`) |
| `POST /api/v1/admin/applications/[id]/decision` | Approve, request correction, or reject application (+ optional `public_media` storefront promotion) | **`requireGlobalRole('super_admin')`** | `decision` (`approved_active` \| `needs_correction` \| `rejected`), `decisionNote`, `promoteStorefrontDocId?` | `200` `{ pharmacyStatus, applicationStatus }` | `pharmacy.application.*` (`strict: true`) |
