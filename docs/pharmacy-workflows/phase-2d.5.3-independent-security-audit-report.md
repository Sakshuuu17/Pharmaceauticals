# Phase 2D.5.3 — Independent Security Audit Report (Public Document Revocation Architecture)

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Audit Type:** Strictly Read-Only Independent Security Audit *(Zero source edits, zero SQL execution, zero test runs)*  
**Date:** December 24, 2026  
**Overall Verdict:** **`CONDITIONAL PASS`**

> **Verdict Basis:** **0 Critical, 0 High, and 0 Medium** security defects were identified in the Phase 2D.5.2 private `public_media` and controlled delivery architecture. Two **Low** non-blocking observations (`REV-AUD-01`, `REV-AUD-02`) and production-only verification items (Vercel Edge CDN caching, production `MalwareScanner` AV integration) are documented below.

---

## 1. Baseline & Scope Inspected

- **Git State (`git status --short`, `git diff --stat`):** Branch `main`, `HEAD` at `f836a8d`; all Phase 2D.1–2D.5.2 work is local and uncommitted (`8` modified tracked files, `360 insertions(+), 69 deletions(-)`, plus untracked Phase 2D files including `supabase/migrations/20261224000014_private_revocable_public_media.sql` and `src/app/api/v1/public/documents/[id]/route.ts`).
- **Source & Documentation Reviewed:**
  - `docs/pharmacy-workflows/phase-2d.5.2-security-remediation-report.md`
  - `docs/pharmacy-workflows/phase-2d.5.2-security-test-matrix.md`
  - `supabase/migrations/20261224000014_private_revocable_public_media.sql`
  - `supabase/migrations/20261224000010_public_views_and_storage_buckets.sql` & `20261224000013_atomic_revocation_and_reverification.sql`
  - `src/services/pharmacy/document.service.ts` (lines 420–724)
  - `src/app/api/v1/public/documents/[id]/route.ts` (lines 1–66)
  - `scripts/test-document-integration.mjs` (lines 360–500)
  - `scripts/test-storage-http-api.mjs` (lines 145–190)

---

## 2. Verification Classification

- **Verified by Source Inspection:**
  - `20261224000014_private_revocable_public_media.sql:5-11`: `public_media` is set to `public = false` and `storage_public_media_select` is dropped, leaving zero `anon` or `authenticated` Storage policies on `public_media`.
  - `20261224000014_private_revocable_public_media.sql:15-51`: `public_pharmacy_profiles` sets `NULL::text AS storefront_image_path` (no internal Storage paths exposed) and exposes `storefront_image_doc_id` only when `p.status = 'approved_active'` and `d` is `approved`, `clean`, `is_deleted = false`, `storage_deleted_at IS NULL`, and unexpired.
  - `src/app/api/v1/public/documents/[id]/route.ts:5-66`: `dynamic = 'force-dynamic'`, `revalidate = 0`; `GET` and `HEAD` share `handlePublicDocumentRequest`, validate UUID (`404` on invalid), invoke `loadControlledPublicDocument`, and emit `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`.
  - `src/services/pharmacy/document.service.ts:654-724`: `loadControlledPublicDocument` checks `is_deleted`, `storage_deleted_at`, `bucket = 'public_media'`, `doc_category = 'storefront_image_approved'`, `review_status = 'approved'`, `scan_status = 'clean'`, `ALLOWED_PUBLIC_IMAGE_MIMES`, `expires_on`, `pharmacy.status = 'approved_active'`, and `pharmacy.storefront_image_doc_id = doc.id` before downloading from private `public_media` via `service_role`.
  - `20261224000013_atomic_revocation_and_reverification.sql:11-88`: `begin_revoke_promoted_document_atomic` detaches `storefront_image_doc_id = NULL` (`WHERE storefront_image_doc_id = v_doc.id`), sets `review_status = 'revoked'`, `is_deleted = true`, leaves `storage_deleted_at = NULL`, and writes `document.revocation.initiated` atomically.
- **Verified by Existing Test Evidence (Phase 2D.5.2 Report & Test Source):**
  - Immediate denial (`404`) on `GET`, `HEAD`, and `Range` requests to `/api/v1/public/documents/[id]` and non-200 on direct Storage URL after `begin_revoke_promoted_document_atomic` while `storage_deleted_at` is `NULL` (`scripts/test-document-integration.mjs:436-455`).
  - Retry (`200`) and repeated revocation (`409`) (`scripts/test-document-integration.mjs:458-477`).
  - Direct client upload and download rejection on `public_media` (`scripts/test-storage-http-api.mjs:153-173`).
- **Not Independently Verified (No Execution Permitted in Read-Only Audit):**
  - Explicit HTTP `404` assertions for `expired`, `rejected`, `infected`, and `scan_unavailable` documents on `/api/v1/public/documents/[id]` (`REV-AUD-02`).
  - Concurrent `POST /promote` + `DELETE /promote` on different documents for the same pharmacy (verified by SQL inspection: `WHERE storefront_image_doc_id = v_doc.id` prevents clearing a newer promoted doc ID).
- **Requires Production Deployment Verification:**
  - Vercel Edge / CDN honoring `Cache-Control: no-store, private, no-cache, max-age=0` without retaining revoked assets.
  - Production `MalwareScanner` AV integration (local `defaultMalwareScanner` returns `scan_unavailable`).

---

## 3. Findings

### `REV-AUD-01` — No App-Level Rate Limit & Full Buffer Read on Controlled Public Delivery (**LOW**)
- **Affected File & Lines:** `src/app/api/v1/public/documents/[id]/route.ts:15-50`; `src/services/pharmacy/document.service.ts:716-723`
- **Evidence:** `handlePublicDocumentRequest` does not call `enforceAuthRateLimit`, and `loadControlledPublicDocument` buffers `await blob.arrayBuffer()` into a `Uint8Array` / `Buffer` rather than streaming `blob.stream()`.
- **Exploit / Failure Scenario:** Repeated unauthenticated `GET` requests to an active `publicDocId` hit PostgreSQL and Storage on every request without app-layer throttling (mitigated in part by the `2 MiB` `STOREFRONT_IMAGE_MAX_BYTES` cap and planned Vercel WAF in production).
- **Required Correction:** Add a public-asset rate limit or rely on Vercel WAF/Edge throttling in production; optionally stream `blob.stream()` directly.
- **Runtime Verification Needed:** Optional load test in staging/production.

### `REV-AUD-02` — Incomplete Sub-State Test Coverage on Controlled Delivery (**LOW**)
- **Affected File & Lines:** `scripts/test-document-integration.mjs:408-423`
- **Evidence:** Integration tests verify `404` for `draft` pharmacy, `licence_scan`, `storefront_image_pending`, `not-a-uuid`, and `revoked`, but do not explicitly test `expired`, `rejected`, `infected`, or `scan_unavailable` documents against `/api/v1/public/documents/[id]`.
- **Exploit / Failure Scenario:** A future refactor of `loadControlledPublicDocument` could regress one of those four guards without failing `test-document-integration.mjs`.
- **Required Correction:** Add unit or integration test cases covering `expired`, `rejected`, `infected`, and `scan_unavailable` on `loadControlledPublicDocument` / `/api/v1/public/documents/[id]`.
- **Runtime Verification Needed:** Yes, when tests are added in a future remediation or Phase 2E.

---

## 4. Regression & Scope Assessment
- **Unrelated Changes / Broken Storefront:** None. `public_media` had `0` objects and `0` existing storefront UI consumers; `public_pharmacy_profiles` preserves its column contract while replacing `storefront_image_path` with `NULL` and adding `storefront_image_doc_id`.
- **`DOC-AUD-01` Closure Assessment:** By architectural and source inspection combined with Phase 2D.5.2 test evidence, the direct-Storage-URL bypass is closed and `DOC-AUD-01` is resolved in local scope.

---

## 5. Recommendation
**Ready for Phase 2D.6** (Phase 2D closure / Git preparation) upon explicit user approval, with `REV-AUD-01` and `REV-AUD-02` tracked as non-blocking Low follow-ups and Vercel CDN + production AV flagged for production deployment verification.
