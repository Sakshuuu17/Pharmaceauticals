# Document Upload & Verification Design — PharmaSite (Phase 2D)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2D.0 — Planning Only  
**Date:** December 24, 2026  

---

## 1. Storage Buckets & Path Rules (Verified Against Migration 004 & 010)
- **`private_docs` (Private Bucket, 5 MiB limit):** Stores `licence_scan`, `storefront_image_pending`, `pharmacist_photo_pending`, `ownership_proof`, `other`.
  - Path format: `<pharmacy_id>/<uuid>.<ext>` (strictly canonical UUID regex + `NOT LIKE '%..%'` enforced by Storage RLS).
  - Zero anonymous access; zero public CDN URLs.
- **`public_media` (Public Bucket, 2 MiB limit):** Stores approved storefront logos (`storefront_image_approved`) and future approved pharmacist photos.
  - Zero client `INSERT`/`UPDATE`/`DELETE` policies. Writes occur **exclusively** via trusted server-side promotion (`createSupabaseAdminClient()`) after `super_admin` approval.

---

## 2. Upload Validation & Security Controls (`AUD-2B3-02`)
All uploads flow through a server-side Next.js Route Handler (`POST /api/v1/pharmacy/documents/upload`) rather than trusting direct browser uploads without inspection:
1. **Authentication & Tenant Check:** `requirePharmacyMembership(['owner', 'admin'], pharmacyId)`.
2. **Size Limits:** `≤ 5 MiB` (`5,242,880` bytes) for `private_docs` licence/supporting documents; `≤ 2 MiB` (`2,097,152` bytes) for storefront images eligible for `public_media` promotion.
3. **Allowed File Types & Magic-Byte Verification:**
   - **Licence / Ownership Documents:** `application/pdf` (`%PDF-`), `image/jpeg` (`FF D8 FF`), `image/png` (`89 50 4E 47 0D 0A 1A 0A`).
   - **Storefront Images:** `image/jpeg`, `image/png`, `image/webp` (`RIFF....WEBP`).
   - **Strictly Rejected:** `image/svg+xml` (XSS risk), HTML, executables (`.exe`, `.sh`, `.js`), archives, and any file whose magic bytes do not match its declared MIME/extension.
4. **Server-Generated Filenames:** Ignore raw `file.name`; generate `crypto.randomUUID() + canonicalExt` server-side to prevent path traversal and overwriting.
5. **Atomic Upload & Metadata Registration:**
   - Upload binary to `private_docs/<pharmacy_id>/<uuid>.<ext>` via server client.
   - Insert `public.documents` metadata row (`bucket = 'private_docs'`, `uploaded_by = context.userId`).
   - **Failed Upload Cleanup:** If `documents` DB insert fails, immediately delete the uploaded Storage object (`supabase.storage.from('private_docs').remove([objectPath])`) so orphaned blobs do not accumulate.
6. **Audit Logging:** Record `document.uploaded` (with `pharmacyId`, `documentId`, `docCategory`, `sizeBytes`, `strict: true`).

---

## 3. Download, Replacement, Retention & Malware Scanning
- **Signed URLs (`GET /api/v1/pharmacy/documents/[id]/signed-url`):**
  - Requires `requirePharmacyMembership(['owner', 'admin'], doc.pharmacy_id)` OR `requireAnyGlobalRole(['super_admin', 'support_reviewer'])`.
  - Verifies `documents.is_deleted === false` and `bucket === 'private_docs'`.
  - Generates a signed URL expiring in **≤ 300 seconds (5 minutes)** and logs `document.signed_url.issued`.
- **Replacement & Soft Deletion:** Because `pharmacy_licences.document_id` and `pharmacies.storefront_image_doc_id` use `ON DELETE RESTRICT`, replacing a document creates a new `documents` row, updates the referencing row (`is_current = false` on old licence or updates `storefront_image_doc_id`), and only marks unreferenced old documents `is_deleted = true`.
- **Malware Scanning:** Magic-byte + MIME + size validation is implemented locally in Phase 2D.3. Dedicated AV/malware scanning (e.g., ClamAV / cloud scan webhook) requires external infrastructure before high-volume production launch.
