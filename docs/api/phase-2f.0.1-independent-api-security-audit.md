# Phase 2F.0.1 — Independent API Architecture & Security Audit

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `c04a935`)  
**Workspace:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals`  
**Audit Type:** Strictly Read-Only Independent Architecture & Security Audit  
**Date:** December 24, 2026  
**Overall Verdict:** **`CONDITIONAL PASS`**

> **Verdict Basis:** Zero **Critical** or **High** security defects were found in the existing 21 API routes or the Phase 2F.0 architecture blueprint. **`FND-2F0-01` (Medium)** is independently confirmed and must be resolved in Phase 2F before implementing public pharmacist photo delivery. Three **Low** items (`FND-2F0-02`, `AUD-2F0-01`, `AUD-2F0-02`) and one **Informational** item (`AUD-2F0-03`) are documented below.

---

## 1. Existing API Inventory Verification
Independently enumerated `src/app/api/**/route.ts`:
- **Exact Count:** **`21`** API route files under `src/app/api/` (plus `src/app/auth/callback/route.ts` for PKCE/recovery callback).
- **Verified Behaviors:**
  - `/api/health` (`GET`): returns `{ status: 'ok', service: 'pharmasite', phase: '2a-foundation' }`, zero secrets.
  - `/api/v1/auth/*` (`5` routes): `POST` handlers with Zod validation and `enforceAuthRateLimit`.
  - `/api/v1/public/documents/[id]` (`GET`, `HEAD`): IP rate-limited, UUID validated (`404`), fresh DB/pharmacy eligibility checks, `blob.stream()`, `no-store` headers.
  - `/api/v1/pharmacy/*` (`7` routes): `onboarding/draft` (**`POST` and `PATCH`**), `onboarding/submit` (`POST`), `profile` (`GET`, `PATCH`), `reverification` (`POST`, `owner` only), `documents` (`GET`), `documents/upload` (`POST`), `documents/[id]/signed-url` (`GET`).
  - `/api/v1/admin/*` (`7` routes): `applications` (`GET`), `applications/[id]` (`GET`), `applications/[id]/decision` (`POST`, `super_admin` only), `documents` (`GET`), `documents/[id]/signed-url` (`GET`), `documents/[id]/review` (`POST`, `super_admin` only), `documents/[id]/promote` (`POST`, `DELETE`, `super_admin` only).

---

## 2. Authorization & Tenant Isolation Review
- **Roles:** Matches approved model (`owner`, `admin`, `staff`, `support_reviewer`, `super_admin`); no invented roles.
- **Reviewer Boundaries:** `support_reviewer` is restricted to read/triage and narrow `get_assignment_conflict_summary(uuid)` boolean/count results; `super_admin` only for approvals, promotions, revocations, settings, roles, and `pharmacist_registry`.
- **Tenant Isolation:** `requirePharmacyMembership(allowedRoles, requestedPharmacyId)` verifies active membership (`is_active = true`, `effective_to IS NULL`), prevents multi-pharmacy ambiguity, and pairs with RLS + composite FKs + `service_role`-only atomic RPCs (`FOR UPDATE` + self-approval blocks).

---

## 3. Pharmacist Photo Delivery Investigation (`FND-2F0-01` — CONFIRMED MEDIUM)
Inspected `supabase/migrations/20261224000010_public_views_and_storage_buckets.sql:65-85`, `20261224000014_private_revocable_public_media.sql:5-51`, and `src/services/pharmacy/document.service.ts:660-724`:
1. `public_pharmacy_pharmacists` (`000010:74`) still projects `d.object_path AS approved_photo_path` (stale pre-014 `public_media` path; `public_media` is now `public = false` with zero public Storage policies).
2. `loadControlledPublicDocument` (`document.service.ts:682`) rejects any `doc_category !== 'storefront_image_approved'`.
3. **Impact:** Approved pharmacist photos cannot currently be delivered publicly, and `approved_photo_path` exposes an unusable internal Storage path.
4. **Smallest Secure Correction (Phase 2F, gated on `OQ-03` & DPDP review):** Update `public_pharmacy_pharmacists` in a new migration to project `NULL::text AS approved_photo_path` and `public_photo_doc_id`, and extend `loadControlledPublicDocument` to permit `pharmacist_photo_approved` only when linked to an active, verified `pharmacy_pharmacist_assignments` row for an `approved_active` pharmacy.

---

## 4. API Contract, Frontend Integration, SEO & Testing Review
- **Contracts & Frontend Integration:** JSON envelopes, error codes, `401`/`403`/`404`/`409`/`429`/`503` mapping, stock `publishedAt`/`isStale` freshness, and `308` slug redirects cleanly support all 5 surfaces without guessing.
- **SEO / Discoverability:** Dynamic metadata, `sitemap.xml`, `robots.txt` exclusions, canonical URLs, and `Pharmacy` JSON-LD data sources are covered without ranking guarantees.
- **Testing Matrix:** Covers anon, unverified `403`, RBAC, cross-tenant/IDOR, mass assignment, negative document states, fail-closed Upstash mocks, and concurrency.

---

## 5. Findings Summary

| ID | Severity | Location | Evidence & Scenario | Required Action | Blocks 2F.1? |
| --- | :---: | --- | --- | --- | :---: |
| **`FND-2F0-01`** | **Medium** | `20261224000010:74`; `document.service.ts:682` | `public_pharmacy_pharmacists` exposes stale `object_path`; controlled delivery blocks `pharmacist_photo_approved` | Update view + `loadControlledPublicDocument` in Phase 2F (gated on `OQ-03`/DPDP) | No (blocks pharmacist photo delivery) |
| **`FND-2F0-02`** | **Low** | `src/lib/http/errors.ts:15-27` | `errorResponse` omits optional `requestId` | Add optional `requestId` in Phase 2F | No |
| **`AUD-2F0-01`** | **Low** | `docs/api/api-endpoint-inventory.md` | Lists `POST /api/v1/pharmacy/onboarding/draft`, omitting `PATCH` (`draft/route.ts:63`) | Note `POST, PATCH` in inventory during Phase 2F | No |
| **`AUD-2F0-02`** | **Low** | `docs/api/api-contract-standards.md` vs `admin/{applications,documents}/route.ts` | Existing Phase 2D admin list routes return `{ items, total }` while new Phase 2F standard uses `{ items, pagination }` | Document legacy vs v2 list envelope explicitly for frontend | No |
| **`AUD-2F0-03`** | **Info** | `src/app/api/health/route.ts:8` | Reports `phase: '2a-foundation'` | Informational only | No |

---

## 6. Phase 2F.1 Readiness & External Blockers
- **Phase 2F.1 Readiness:** **Ready** to begin Phase 2F.1 backend API implementation upon explicit user approval (resolving `FND-2F0-01` before public pharmacist photo endpoints).
- **External Blockers (Unchanged):** Live Upstash Redis, production `MalwareScanner` AV, Vercel Edge CDN `no-store` verification, `OQ-01`–`OQ-07`, `OQ-20`–`OQ-22`, signed UP FSDA circular, DPDP legal review, and Pro budget approvals.
