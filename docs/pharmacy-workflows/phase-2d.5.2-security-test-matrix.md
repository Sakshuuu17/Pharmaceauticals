# Phase 2D.5.2 — Security Test Matrix

**Project:** PharmaSite (VinayakAI)  
**Date:** December 24, 2026

| Test ID | Security Requirement | Attack / Failure Scenario | Expected Result | Actual Result | Command / Location | Pass/Fail | Limitation |
| --- | --- | --- | --- | --- | --- | :---: | --- |
| `SEC-2D52-01` | Direct `public_media` Storage access denied | Anonymous `GET /storage/v1/object/public/public_media/...` and authenticated `.download()` | Denied (`!== 200` / error) | Denied before & after revocation | `scripts/test-document-integration.mjs`, `scripts/test-storage-http-api.mjs` | **PASS** | None |
| `SEC-2D52-02` | Controlled delivery serves only eligible active assets | `GET` & `HEAD /api/v1/public/documents/[id]` for `approved_active` pharmacy + `approved` + `clean` doc | `200` + `no-store, private, no-cache, max-age=0` + `nosniff` | `200` with exact security headers & PNG bytes | `scripts/test-document-integration.mjs` | **PASS** | Local Next.js server (no Vercel Edge CDN) |
| `SEC-2D52-03` | Ineligible/private/pending/invalid IDs denied | Request `draft` pharmacy doc, `licence_scan`, `storefront_image_pending`, `not-a-uuid` | `404` without metadata leak | All returned `404` | `scripts/test-document-integration.mjs` | **PASS** | None |
| `SEC-2D52-04` | Immediate revocation under Storage deletion failure | Run `begin_revoke_promoted_document_atomic` (`storage_deleted_at = NULL`, blob still in Storage), then `GET`/`HEAD`/Range & direct Storage URL | All immediately denied (`404` / `!== 200`) | `GET=404`, `HEAD=404`, `Range=404`, direct Storage `!== 200` | `scripts/test-document-integration.mjs` | **PASS** | None |
| `SEC-2D52-05` | Retryable Storage cleanup & idempotency | Retry `DELETE /promote` after Phase 1, then repeat `DELETE /promote` | Retry `200` + `storage_deleted_at` set; repeat `409` | Retry `200`, `storage_deleted_at` set, repeat `409` | `scripts/test-document-integration.mjs` | **PASS** | None |
| `SEC-2D52-06` | `public_pharmacy_profiles` hides Storage paths | Query `public_pharmacy_profiles` before & after revocation | `storefront_image_path` is `null`; `storefront_image_doc_id` cleared on revoke | Verified `null` path & cleared doc ID | `scripts/test-document-integration.mjs` | **PASS** | None |
| `SEC-2D54-01` | Negative states denied on controlled delivery | `GET`/`HEAD`/`Range` for `expired`, `rejected`, `infected`, `scan_unavailable` | `404` with `0` bytes for all 4 states; eligible doc remains `200` | Verified `404` (`0` bytes) across all 4 states & `200` restored | `scripts/test-document-integration.mjs` | **PASS** | None |
