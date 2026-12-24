# Pharmacy Workflows Test Matrix — PharmaSite (Phase 2D)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2D.0 — Planning Only *(Planned tests only — not executed yet)*  
**Date:** December 24, 2026  

---

## 1. Unit Tests
1. **Zod Schemas:** Onboarding draft, profile update, operating hours JSON, Indian pincode (`^[1-9][0-9]{5}$`), licence dates (`retention_due_on >= issued_on`), and admin decision (`decisionNote` required on reject/correction).
2. **State Transition Validator:** Pure state-machine checks ensuring only valid `pharmacy_status` transitions are allowed and `owner`/`admin` cannot transition to `approved_active`.
3. **Magic-Byte File Validator:** Accepts valid PDF/JPEG/PNG/WebP headers; rejects `.exe` renamed to `.pdf`, SVG XSS payloads, empty files, and >5 MiB files.
4. **Role & Guard Checks:** `staff` denied profile/document mutations; `support_reviewer` denied approvals/verifications.

## 2. Integration Tests (Local Supabase `55321` + Next.js Server)
1. **Onboarding Flow:** Verified user creates `draft` -> `owner` membership created -> uploads PDF licence scan -> adds `pharmacy_licences` -> submits (`pending_review`).
2. **Correction & Resubmission:** `super_admin` returns `needs_correction` with note -> `owner` edits & resubmits (`pending_review`) -> `super_admin` verifies licence & approves (`approved_active`) -> appears in `public_pharmacy_profiles` (without `legal_name` or `issued_on`/`retention_due_on`).
3. **Profile Updates:** `owner`/`admin` updates `display_name`/`public_phone`; post-approval legal-name edit triggers `re_verification_required`.
4. **Document Upload & Signed URL:** Upload to `private_docs`, signed URL works within 300s, failed DB insert cleans up Storage blob, storefront promotion copies to `public_media`.

## 3. Security Tests
1. **Cross-Tenant & IDOR:** Pharmacy A `owner` requesting Pharmacy B's `pharmacyId` or `documentId` gets `403`/`404`.
2. **MIME Spoofing & Magic-Byte Mismatch:** Uploading `text/plain` or ELF/PE bytes as `application/pdf` returns `400` and writes zero bytes to Storage.
3. **Unauthorized Promotion:** Client attempting direct `public_media` upload or `public_media` `documents` insert is rejected by Storage/DB RLS.
4. **Direct PostgREST Bypass:** `owner` attempting `PATCH` on `pharmacies.status` or `pharmacy_licences.verification_status` via PostgREST fails (`42501`).
5. **Audit Log Integrity:** `audit_logs` records every submission, upload, signed URL, verification, and approval; `anon`/`authenticated` `INSERT` rejected.
6. **Deferred Phase 2B Storage Test (`AUD-2B3-01`):** Tighten `scripts/test-storage-http-api.mjs` lines 184 & 194 to exact expected HTTP error statuses.

## 4. Regression Tests
- Re-run `scripts/test-auth-unit.mjs`, `scripts/test-guards.mjs`, `scripts/test-auth-integration.mjs`, `supabase test db` (33 pgTAP assertions), and `scripts/test-storage-http-api.mjs`.
