# Storage Security & Verification Plan — PharmaSite (Phase 2B.0)

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 24, 2026  
**Version:** 1.0  

---

## 1. Bucket Architecture Verification Checklist

| Bucket | Public? | Max Size | Allowed MIME Types | Upload Authority | Read Authority |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **`private_docs`** | **No** | **5 MB** | `application/pdf`, `image/jpeg`, `image/png` | Authenticated active member strictly to `<own_pharmacy_id>/...` | Own active member & `super_admin` / `support_reviewer` **via ≤300s signed URLs only** |
| **`public_media`** | **Yes (CDN)** | **2 MB** | `image/jpeg`, `image/png`, `image/webp` *(SVG strictly blocked!)* | **Server-side (`SERVICE_ROLE`) promotion only** for `pharmacist_photo_approved` *(and recommended for storefront images)* | Public read |

---

## 2. Database-Layer `storage.objects` RLS Test Cases (pgTAP `01_rls_and_integrity_tests.sql` Assertions 27–33)

> **Scope Note (`TQA-03`):** Assertions 27–33 in `supabase/tests/01_rls_and_integrity_tests.sql` test **PostgreSQL `storage.objects` RLS policies only** — they do **not** exercise the Supabase Storage HTTP API, `file_size_limit`, `allowed_mime_types`, or signed URL endpoints.

| Test ID | Attack / Scenario | Expected Result |
| :--- | :--- | :--- |
| **ST-01** | Anonymous HTTP `GET` to any object URL in `private_docs` | **400 / 403 / 404** (never serves licence scan or pending pharmacist photo) |
| **ST-02** | Pharmacy A JWT attempts `SELECT` or `INSERT` under `<pharmacy_b_id>/...` in `private_docs` | **Blocked by Storage RLS** |
| **ST-03** | Pharmacy A JWT attempts direct `INSERT` into `public_media` | **Blocked by Storage RLS** (prevents premature CDN exposure of unapproved pharmacist photos — `AUD-SEC-01`) |
| **ST-04** | Signed URL generated for `private_docs` licence scan | Expires in **≤ 300 seconds**; returns invalid/expired error after 301s; admin view writes `audit_logs` entry |
| **ST-05** | Upload spoofed `.exe` / `.html` / `.svg` renamed to `.jpg` or `.pdf` | **Rejected** by server-side magic-byte & MIME inspection before Storage write |
| **ST-06** | Upload >5 MB file to `private_docs` or >2 MB file to `public_media` | **Rejected** at both API validation and bucket size-limit config |
| **ST-07** | Path traversal filename (`../../other-pharmacy/scan.pdf`) | **Rejected / ignored** — server generates `<pharmacy_id>/<category>/<uuid>.<ext>` |
| **ST-08** | Pharmacist assignment ends (`effective_to` set) or DPDP erasure approved | Server removes/archives photo from `public_media`; public URL no longer serves departed photo |
| **ST-09** | Super Admin approves pharmacist without lawful-basis field set | **Blocked** — server refuses `public_media` promotion until `lawful_basis_type` & `notice_acknowledged_at` are recorded |
| **ST-10** | Authorized Pharmacy A owner uploads to `<pharmacy_a>/...` in `private_docs` and reads own object | **Allowed** (`01_rls_and_integrity_tests.sql` assertions 27–28) |
| **ST-11** | Malformed 36-char Storage path (`not-a-valid-uuid-at-all-36-chars-xx/test.pdf`) | **Fails closed with `42501`** (no `22P02` cast crash — assertion 31) |

---

## 3. Local Supabase Storage HTTP API Test Plan (`TQA-03` — Pending Live Docker/Storage Execution)

Once local Supabase Storage (`http://127.0.0.1:54321/storage/v1`) is running via Docker, execute an integration suite verifying actual HTTP API enforcement:
1. **Authenticated Upload:** Pharmacy A owner uploads a valid `< 5 MB` PDF to `private_docs/<pharmacy_a>/licence_scan/<uuid>.pdf` → `200 OK`.
2. **Authorized Download/Read:** Pharmacy A owner downloads own object via authenticated Storage API / signed URL → `200 OK`.
3. **Cross-Tenant Denial:** Pharmacy B owner requests Pharmacy A's object or uploads into `<pharmacy_a>/...` → `403` / `400`.
4. **MIME Restrictions:** Upload `.svg`, `.html`, or `.exe` (with `Content-Type: image/svg+xml` or spoofed extension) → rejected (`415` / `400`).
5. **File-Size Restrictions:** Upload `5.1 MB` file to `private_docs` or `2.1 MB` image to `public_media` → rejected (`413` / `400`).
6. **Signed URL Behavior:** Request `createSignedUrl(..., 300)` for `private_docs`; valid before 300s, rejected after expiry; anonymous direct public URL to `private_docs` fails.
