# Phase 2D.5.2 — Public Document Revocation Architecture & Security Remediation Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Phase:** 2D.5.2 — Public Document Revocation Architecture & Security Remediation  
**Date:** December 24, 2026  
**Overall Verdict:** **`PASS`** (Local Implementation & Security Verification)

---

## 1. Executive Summary
Phase 2D.5.2 eliminates the direct-Storage-URL bypass identified in `DOC-AUD-01` during Phase 2D.5.1. By converting `public_media` to a **private** bucket (`public = false`), removing `storage_public_media_select`, omitting internal Storage `object_path` from `public_pharmacy_profiles`, and serving approved storefront media exclusively through a non-cached controlled delivery endpoint (`GET`/`HEAD /api/v1/public/documents/[id]`), **revocation immediately blocks all future access even if physical Storage deletion fails**.

---

## 2. Original Security Weakness & Threat Model
- **Weakness:** In Phase 2D.5.1, `public_media` had `public = true` and `storage_public_media_select` (`TO anon, authenticated`). When `begin_revoke_promoted_document_atomic` succeeded but Storage deletion failed (`502 STORAGE_DELETE_FAILED`), direct requests to `/storage/v1/object/public/public_media/<path>` continued returning `HTTP 200`.
- **Threat Model:** Any client holding a previously observed `public_media` URL could bypass database revocation and continue retrieving a revoked storefront image during Storage cleanup retries.

---

## 3. Preflight Architecture Findings & Selected Architecture
- **Preflight Inventory:** `public_media` contained `0` objects in `storage.objects` and `0` rows in `public.documents`; no public storefront UI consumed direct `public_media` URLs yet.
- **Selected Architecture:**
  1. **Private `public_media` Bucket:** Converted existing `public_media` to `public = false` and dropped `storage_public_media_select` (`supabase/migrations/20261224000014_private_revocable_public_media.sql`), preserving `service_role`-only access without introducing a redundant bucket.
  2. **Safe Public View:** Updated `public.public_pharmacy_profiles` to return `NULL::text AS storefront_image_path` and expose `storefront_image_doc_id` only when the document is `approved`, `clean`, non-deleted, `storage_deleted_at IS NULL`, and unexpired.
  3. **Controlled Delivery Endpoint (`src/app/api/v1/public/documents/[id]/route.ts`):** Performs fresh authoritative checks (`loadControlledPublicDocument` in `src/services/pharmacy/document.service.ts`) on every `GET` and `HEAD` request before streaming from private `public_media` via `service_role`.
- **Alternatives Considered:** Creating a separate `revocable_public_media` bucket was rejected as unnecessary duplication since `public_media` had zero unrelated assets and zero breaking consumers.

---

## 4. Database, Storage & Controlled Delivery Details
- **Migration 014 (`20261224000014_private_revocable_public_media.sql`):**
  - `UPDATE storage.buckets SET public = false WHERE id = 'public_media';`
  - `DROP POLICY IF EXISTS storage_public_media_select ON storage.objects;`
  - Recreated `public.public_pharmacy_profiles` omitting `object_path` and exposing `storefront_image_doc_id`.
- **Controlled Delivery (`GET`/`HEAD /api/v1/public/documents/[id]`):**
  - `dynamic = 'force-dynamic'`, `revalidate = 0`.
  - Validates UUID (`404` on invalid/missing/ineligible to prevent enumeration), checks `is_deleted = false`, `storage_deleted_at IS NULL`, `bucket = 'public_media'`, `doc_category = 'storefront_image_approved'`, `review_status = 'approved'`, `scan_status = 'clean'`, unexpired `expires_on`, allowed image MIME (`image/jpeg`, `image/png`, `image/webp`), `pharmacies.status = 'approved_active'`, and `pharmacies.storefront_image_doc_id = doc.id`.
  - Response headers: `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`.

---

## 5. Revocation State Machine & Failure/Recovery Behavior
1. **Active:** `review_status = 'approved'`, `scan_status = 'clean'`, `is_deleted = false`, `storage_deleted_at = NULL`, `pharmacies.storefront_image_doc_id = doc.id` -> Controlled delivery returns `200`.
2. **Access Revoked / Storage Cleanup Pending (`begin_revoke_promoted_document_atomic`):** Immediately detaches `storefront_image_doc_id = NULL`, sets `review_status = 'revoked'`, `is_deleted = true`, `storage_deleted_at = NULL`, and logs `document.revocation.initiated`. **Both controlled delivery (`GET`/`HEAD`/Range) and direct Storage URLs return `404`/non-200 immediately**, even if Storage deletion fails with `502 STORAGE_DELETE_FAILED`.
3. **Revocation Completed (`complete_revoke_promoted_document_atomic`):** After idempotent Storage deletion succeeds, sets `storage_deleted_at = now()` and logs `document.revoked`. Repeated calls return `409 ALREADY_REVOKED`.

---

## 6. Cache / CDN Analysis & Limitations
- Local tests verified `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, `X-Content-Type-Options: nosniff`, and that `GET`, `HEAD`, and `Range` requests are immediately denied (`404`) after `begin_revoke_promoted_document_atomic`.
- **Limitation:** Production Vercel Edge/CDN cache behavior cannot be verified locally and requires post-deployment smoke testing.

---

## 7. Verification & Regression Results (0 Failed, 0 Skipped)

| Check | Result |
| --- | --- |
| `npm run format:check && npm run lint && npm run typecheck` | **PASS** (`0`) |
| `node scripts/validate-migrations.mjs` | **PASS** (`14` migrations, `20/20` RLS tables) |
| Unit & guard suites (`17/17`) | **PASS** (`17/17`) |
| `npx next build --webpack` | **PASS** (`0`) |
| Secret scan (`grep -rnE`) | **PASS** (`NO_SECRETS_FOUND`) |
| `supabase test db` | **PASS** (`33/33`) |
| `node scripts/test-storage-http-api.mjs` | **PASS** (`6/6`, including direct `public_media` download rejection) |
| `node --test scripts/test-document-integration.mjs` | **PASS** (`1/1`, including immediate `404` on `GET`/`HEAD`/Range under simulated Storage failure) |
| `node --test scripts/test-profile-and-concurrency.mjs` | **PASS** (`1/1`) |
| `node --test scripts/test-auth-integration.mjs scripts/test-onboarding-integration.mjs` | **PASS** (`7/7`) |

---

## 8. Remaining External Dependencies, Git Status & Production Safety
- **External Dependencies:** Production `MalwareScanner` AV integration and distributed Upstash Redis + Vercel WAF rate limiting.
- **Git Status:** Branch `main`, `HEAD` at `f836a8d`; all Phase 2D work remains local and uncommitted.
- **Production Safety:** Confirmed `linked_project: null`; zero production Supabase operations or Vercel deployments occurred.
