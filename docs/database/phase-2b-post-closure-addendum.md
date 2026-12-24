# Phase 2B Post-Closure Addendum — Phase 2D Schema & `public_media` Reconciliation

**Project:** PharmaSite (VinayakAI)  
**Date:** December 24, 2026  
**Scope:** Non-retroactive documentation addendum reconciling Phase 2B (`docs/database/phase-2b-final-closure-report.md`) with subsequent Phase 2D migrations (`000011`–`000014`).

> **Historical Preservation Notice:** Phase 2B's original closure verdict (`PASS` on local database closure at commit `f43bc50`) is historical and is **not** being rewritten. This addendum records subsequent Phase 2D architectural changes.

---

## 1. Original Phase 2B Design (Migrations `000001`–`000010`)
- Phase 2B originally closed with **10 migrations** (`20261224000001` through `20261224000010`), committed at `f43bc50`.
- Under `20261224000010_public_views_and_storage_buckets.sql`, `public_media` was created with `public = true` and `storage_public_media_select` (`TO anon, authenticated`), while `public.public_pharmacy_profiles` exposed `d.object_path AS storefront_image_path`.

---

## 2. Subsequent Phase 2D Migrations (Total Count Now `14`)
Phase 2D introduced **4 additional sequential migrations** (`000011`–`000014`), bringing the total migration count in `supabase/migrations/` from **10 to 14**:

1. `20261224000011_atomic_onboarding_and_profile_description.sql`: Adds `pharmacies.description`, updates `public_pharmacy_profiles`, and adds `submit_pharmacy_application_atomic` and `decide_pharmacy_application_atomic`.
2. `20261224000012_document_lifecycle_and_review.sql`: Adds `document_review_status` and `malware_scan_status` enums, document lifecycle columns, `documents_insert_private_pending_only`, `review_document_atomic`, and `promote_storefront_document_atomic`.
3. `20261224000013_atomic_revocation_and_reverification.sql`: Adds `documents.storage_deleted_at`, `begin_revoke_promoted_document_atomic`, `complete_revoke_promoted_document_atomic`, and `request_legal_reverification_atomic`.
4. `20261224000014_private_revocable_public_media.sql`: Converts `public_media` to `public = false`, drops `storage_public_media_select`, sets `storefront_image_path` to `NULL` in `public_pharmacy_profiles`, and exposes `storefront_image_doc_id` only for eligible active/approved/clean/unexpired documents.

---

## 3. Why `public_media` Was Changed & How Controlled Delivery Works
- **Motivation:** During Phase 2D.5.1 independent auditing (`DOC-AUD-01`), direct requests to `/storage/v1/object/public/public_media/<path>` continued returning `HTTP 200` if physical Storage deletion failed after database revocation.
- **Controlled Delivery Architecture:**
  - `public_media` is now a **private** bucket (`public = false`) with zero `anon`/`authenticated` Storage policies (`service_role` only).
  - Storefront images are served exclusively via `GET`/`HEAD /api/v1/public/documents/[id]` (`src/app/api/v1/public/documents/[id]/route.ts`), which enforces IP-scoped rate limiting (`120 req / 60s`), runs fresh authoritative DB/pharmacy eligibility checks (`loadControlledPublicDocument`), streams bytes via `blob.stream()`, and returns `Cache-Control: no-store, private, no-cache, max-age=0`, `Pragma: no-cache`, `Expires: 0`, and `X-Content-Type-Options: nosniff`.
  - Revocation (`begin_revoke_promoted_document_atomic`) immediately blocks all subsequent controlled delivery requests (`404`) and direct Storage access (`!== 200`), even if physical Storage deletion fails (`502 STORAGE_DELETE_FAILED`) and requires retry.

---

## 4. Supporting Tests, Audits & Current Production Blockers
- **Supporting Local Evidence:**
  - Phase 2D.5.2–2D.5.7 implementation, hardening, and independent audit reports (`docs/pharmacy-workflows/phase-2d.5.2-security-remediation-report.md` through `phase-2d.5.7-independent-rate-limiter-verification-report.md`).
  - `scripts/validate-migrations.mjs` (`14` migrations, `20/20` RLS tables), `supabase test db` (`33/33`), `scripts/test-storage-http-api.mjs` (`6/6`), `scripts/test-document-integration.mjs` (`1/1`), and `scripts/test-auth-unit.mjs`.
- **Outstanding Production Verification / Blockers:**
  1. Live distributed Upstash Redis rate-limit verification across multiple Vercel instances.
  2. Production `MalwareScanner` AV integration (uploads remain quarantined in `pending_scan` locally).
  3. Vercel Edge CDN `Cache-Control: no-store` verification post-deployment.
  4. Unresolved external legal/business decisions (`OQ-01`–`OQ-07`, `OQ-20`–`OQ-22`, signed UP FSDA circular copies, DPDP counsel review, and Pro tier budget approvals).
