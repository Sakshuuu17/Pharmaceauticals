# PharmaSite — Complete API Endpoint Inventory

**Project:** PharmaSite (VinayakAI)  
**Baseline:** `main` at `c04a935` (14 migrations, 20 RLS tables)  
**Phase:** 2F.0 — Backend API Readiness & Architecture Audit (Planning Only)

---

## 1. Existing Implemented Endpoints (`21` Routes)

| Method | Path | Domain | Auth / Role | Status |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | Ops *(phase label `'2a-foundation'` descriptive; external monitor usage unverified — `AUD-2F0-03`)* | Public (`none`) | Implemented |
| `POST` | `/api/v1/auth/register` | Auth | Public (`none`) | Implemented |
| `POST` | `/api/v1/auth/login` | Auth | Public (`none`) | Implemented |
| `POST` | `/api/v1/auth/logout` | Auth | Authenticated | Implemented |
| `POST` | `/api/v1/auth/forgot-password` | Auth | Public (`none`) | Implemented |
| `POST` | `/api/v1/auth/reset-password` | Auth | Recovery session | Implemented |
| `GET`, `HEAD` | `/api/v1/public/documents/[id]` | Public | Public (`none`, IP rate-limited) | Implemented |
| `GET`, `POST` | `/api/v1/public/storefront` | Public (`GET`: single configured pharmacy via `CLIENT_PHARMACY_SLUG` + `get_configured_storefront()`, `stockEnabled: false`, pharmacist photos deferred, `no-store`, `X-Request-Id`, `120/min/IP`; `POST`: `405 METHOD_NOT_ALLOWED`, zero DB access) | Public (`none`, IP rate-limited) | Implemented |
| `GET` | `/api/v1/public/pharmacies` | Public (retired single-pharmacy scope; returns `410 ENDPOINT_RETIRED`; `no-store`; `X-Request-Id`; `60/min/IP`) | Public (`none`, IP rate-limited) | Retired (`410`) |
| `POST`, `PATCH` | `/api/v1/pharmacy/onboarding/draft` | Pharmacy (`POST`: verified user `createDraftSchema` -> `201 { ok, pharmacyId, slug, status }`; `PATCH`: verified `owner`/`admin` `updateDraftSchema` -> `200 { ok, pharmacy }`; `onboarding_draft` rate limit; `400/401/403/404/409/429/500/503`) | Verified User (`POST`) / `owner`, `admin` (`PATCH`) | Implemented |
| `POST` | `/api/v1/pharmacy/onboarding/submit` | Pharmacy | Verified `owner`, `admin` | Implemented |
| `GET`, `PATCH` | `/api/v1/pharmacy/profile` | Pharmacy | `owner`, `admin`, `staff` (`GET`); `owner`, `admin` (`PATCH`) | Implemented |
| `POST` | `/api/v1/pharmacy/reverification` | Pharmacy | Verified `owner` | Implemented |
| `GET` | `/api/v1/pharmacy/documents` | Pharmacy | Verified `owner`, `admin` | Implemented |
| `POST` | `/api/v1/pharmacy/documents/upload` | Pharmacy | Verified `owner`, `admin` | Implemented |
| `GET` | `/api/v1/pharmacy/documents/[id]/signed-url` | Pharmacy | Verified `owner`, `admin` | Implemented |
| `GET` | `/api/v1/admin/applications` | Admin *(returns legacy `{ items, total }` — `AUD-2F0-02`)* | `super_admin`, `support_reviewer` | Implemented |
| `GET` | `/api/v1/admin/applications/[id]` | Admin | `super_admin`, `support_reviewer` | Implemented |
| `POST` | `/api/v1/admin/applications/[id]/decision` | Admin | `super_admin` | Implemented |
| `GET` | `/api/v1/admin/documents` | Admin *(returns legacy `{ items, total }` — `AUD-2F0-02`)* | `super_admin`, `support_reviewer` | Implemented |
| `GET` | `/api/v1/admin/documents/[id]/signed-url` | Admin | `super_admin`, `support_reviewer` | Implemented |
| `POST` | `/api/v1/admin/documents/[id]/review` | Admin | `super_admin` | Implemented |
| `POST`, `DELETE` | `/api/v1/admin/documents/[id]/promote` | Admin | `super_admin` | Implemented |

---

## 2. Proposed Endpoints for Phase 2F Implementation

### A. Public Discovery, Stock & Submission APIs
| Method | Path | Purpose | Auth / Role | Rate Limit | Audit | DB Source |
| --- | --- | --- | --- | --- | :---: | --- |
| `GET` | `/api/v1/public/pharmacies/[slug]` | *(Superseded by `/api/v1/public/storefront` for single-pharmacy scope)* | Public | `120/min/IP` | No | Superseded |
| `GET` | `/api/v1/public/medicines/search` | *(Superseded / disabled — single-pharmacy scope, public stock disabled)* | Public | `60/min/IP` | No | Superseded |
| `POST` | `/api/v1/public/complaints` | Submit public complaint/correction | Public | `5/hr/IP` | Yes | `complaints`, `audit_logs` |
| `POST` | `/api/v1/public/privacy-requests` | Submit DPDP export/correction/erasure request | Public / Auth | `5/hr/IP` | Yes | `privacy_requests`, `audit_logs` |

### B. Account & Session Context
| Method | Path | Purpose | Auth / Role | Rate Limit | Audit | DB Source |
| --- | --- | --- | --- | --- | :---: | --- |
| `GET`, `PATCH` | `/api/v1/account/me` | Current user profile, global roles, active pharmacy memberships | Authenticated | `60/min/IP` | `PATCH` | `user_profiles`, `user_roles`, `pharmacy_memberships` |

### C. Pharmacy Admin Endpoints (Tenant-Scoped to Active `pharmacyId`)
| Method | Path | Purpose | Role | Rate Limit | Audit | DB Source |
| --- | --- | --- | --- | --- | :---: | --- |
| `GET` | `/api/v1/pharmacy/overview` | Dashboard summary (status, completion, counts) | `owner`, `admin`, `staff` | `60/min` | No | `pharmacies`, `pharmacy_applications`, `stock_publication_snapshots` |
| `GET`, `POST`, `PATCH`, `DELETE` | `/api/v1/pharmacy/memberships` | View/invite/update/deactivate store staff | `owner` (write); `owner`, `admin` (read) | `30/hr` | Yes | `pharmacy_memberships`, `audit_logs` |
| `GET` | `/api/v1/pharmacy/applications` | Application status & review history | `owner`, `admin` | `60/min` | No | `pharmacy_applications` |
| `GET`, `POST` | `/api/v1/pharmacy/licences` | List & add drug licences (`document_id` same-pharmacy) | `owner`, `admin` | `20/hr` | Yes | `pharmacy_licences`, `documents`, `audit_logs` |
| `GET`, `POST`, `PATCH` | `/api/v1/pharmacy/pharmacists` | List & assign/retire pharmacists (`effective_to`) | `owner`, `admin` | `20/hr` | Yes | `pharmacy_pharmacist_assignments`, `audit_logs` |
| `GET`, `POST`, `PATCH`, `DELETE` | `/api/v1/pharmacy/medicines` | Manage store medicine catalogue (soft delete) | `owner`, `admin` (`read`: `staff`) | `60/min` | Yes | `pharmacy_medicines`, `medicines`, `medicine_categories` |
| `GET`, `PUT` | `/api/v1/pharmacy/stock` | Read & save draft `stock_records` (<=200 items/batch) | `owner`, `admin`, `staff` | `60/min` | No (draft) | `stock_records` |
| `POST`, `GET` | `/api/v1/pharmacy/stock/publish` & `/history` | Atomic snapshot publish & history | `owner`, `admin`, `staff` | `20/hr` | Yes (`RPC`) | `publish_stock_snapshot`, `stock_publication_snapshots` |
| `GET` | `/api/v1/pharmacy/activity` | Own pharmacy activity feed (`audit_logs`) | `owner`, `admin` | `60/min` | No | `audit_logs` |

### D. Super Admin & Reviewer Endpoints
| Method | Path | Purpose | Role | Rate Limit | Audit | DB Source |
| --- | --- | --- | --- | --- | :---: | --- |
| `GET` | `/api/v1/admin/overview` | Platform KPIs, stale stock (>7d), conflicts | `super_admin`, `support_reviewer` | `60/min` | No | `pharmacies`, `pharmacy_applications`, `stock_publication_snapshots` |
| `GET`, `POST` | `/api/v1/admin/pharmacies/[id]/status` | Suspend / reactivate pharmacy | `super_admin` | `60/hr` | Yes | `pharmacies`, `audit_logs` |
| `POST` | `/api/v1/admin/licences/[id]/verify` | Verify/flag/reject drug licence | `super_admin` | `60/hr` | Yes | `pharmacy_licences`, `audit_logs` |
| `POST` | `/api/v1/admin/pharmacists/[id]/verify` | Verify pharmacist assignment & promote photo | `super_admin` | `60/hr` | Yes | `pharmacy_pharmacist_assignments`, `documents`, `audit_logs` |
| `GET` | `/api/v1/admin/pharmacists/[id]/conflicts` | Narrow boolean/count conflict summary | `super_admin`, `support_reviewer` | `60/min` | No | `get_assignment_conflict_summary(uuid)` |
| `GET`, `PATCH` | `/api/v1/admin/complaints` | Triage & resolve complaints | `super_admin`, `support_reviewer` | `60/hr` | Yes | `complaints`, `audit_logs` |
| `GET`, `PATCH` | `/api/v1/admin/privacy-requests` | Process DPDP requests (export/erasure) | `super_admin` | `30/hr` | Yes | `privacy_requests`, `audit_logs` |
| `GET`, `PATCH` | `/api/v1/admin/settings` | Manage `platform_settings` (`auth.uid()` enforced) | `super_admin` | `30/hr` | Yes | `platform_settings`, `audit_logs` |
| `GET`, `POST` | `/api/v1/admin/users` | List users & grant/revoke roles (protects last `super_admin`) | `super_admin` | `30/hr` | Yes | `user_profiles`, `user_roles`, `audit_logs` |
| `GET` | `/api/v1/admin/audit-logs` | Filter/paginate immutable audit logs | `super_admin` | `60/min` | On export | `audit_logs` |
