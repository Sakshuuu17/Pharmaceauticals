# Database Design — PharmaSite (Conceptual Blueprint)

**Document Status:** Corrected — Phase 1.6 Approved Architecture Corrections (v1.1)  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.1  

> **No SQL Migrations Created:** This is a conceptual PostgreSQL design blueprint only. Exact DDL migrations will be authored only in an approved future implementation phase after resolving `OQ-05`, `OQ-07`, `OQ-20`, `OQ-21`, and `OQ-22`.

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    user_profiles ||--o{ pharmacy_memberships : "has"
    user_profiles ||--o{ user_roles : "holds"
    pharmacies ||--o{ pharmacy_slug_history : "redirects old slug"
    pharmacies ||--o{ pharmacy_memberships : "managed by"
    pharmacies ||--o{ pharmacy_applications : "submitted via"
    pharmacies ||--o{ pharmacy_licences : "holds"
    pharmacies ||--o{ pharmacy_pharmacist_assignments : "owns association"
    pharmacist_registry ||--o{ pharmacy_pharmacist_assignments : "optional verified ref"
    pharmacies ||--o{ pharmacy_medicines : "lists"
    medicine_categories ||--o{ medicines : "classifies"
    medicines ||--o{ pharmacy_medicines : "referenced by"
    pharmacy_medicines ||--o{ stock_records : "tracks draft"
    pharmacies ||--o{ stock_publication_snapshots : "publishes"
    stock_publication_snapshots ||--o{ stock_snapshot_items : "contains"
    pharmacies ||--o{ documents : "attaches"
    pharmacies ||--o{ complaints : "reported via"
    user_profiles ||--o{ audit_logs : "performs"
```

---

## 2. Proposed Tables (Conceptual Specification)

All primary keys default to `uuid` (`gen_random_uuid()`); all timestamps use `timestamptz` stored in **UTC** (displayed in **IST**).

### 2.1 Identity, Roles & Tenancy

| Table | Purpose | Key Columns & Types | PK / FKs / Unique / Indexes | Sensitive Fields & Retention |
| :--- | :--- | :--- | :--- | :--- |
| **`user_profiles`** | App metadata mirroring `auth.users` | `id` (`uuid`), `full_name` (`text`), `phone` (`text`, nullable), `status` (`enum: active, disabled`), `created_at`, `updated_at` | PK: `id` → FK `auth.users(id)` | Personal name/phone; anonymize on DPDP erasure |
| **`user_roles`** | Protected global platform roles (never client-editable) | `id` (`uuid`), `user_id` (`uuid`), `role` (`enum: super_admin, support_reviewer`), `granted_by` (`uuid`), `granted_at` | PK: `id`; FK: `user_id`, `granted_by`; Unique: `(user_id, role)` | High sensitivity (privilege escalation target) |
| **`pharmacies`** | Core pharmacy entity & lifecycle status | `id` (`uuid`), `slug` (`text`), `legal_name` (`text`), `display_name` (`text`), `pharmacy_type` (`enum: retail, hospital`), `status` (`enum: draft, pending_review, needs_correction, approved_active, re_verification_required, suspended, temporarily_unpublished, permanently_closed, rejected`), `address_line`, `district` (`text`), `city`, `pincode`, `public_phone`, `public_email`, `operating_hours` (`jsonb`), `storefront_image_doc_id` (`uuid`, nullable), `last_stock_published_at` (`timestamptz`), `created_at`, `updated_at` | PK: `id`; Unique: `slug` (immutable post-approval except via Super Admin slug change); **Composite FK:** `(id, storefront_image_doc_id)` → `documents(pharmacy_id, id)`; Index: `(status, district, city)`, `pincode`, trigram on `display_name` | Legal address public; internal notes kept in separate table |
| **`pharmacy_slug_history`** *(AUD-DB-06)* | Redirect map preserving printed QR continuity if an approved slug ever changes | `id` (`uuid`), `pharmacy_id` (`uuid`), `old_slug` (`text`), `changed_by` (`uuid`), `reason` (`text`), `changed_at` (`timestamptz`) | PK: `id`; FK: `pharmacy_id`, `changed_by`; Unique: `old_slug` (cannot be reassigned to a different pharmacy!) | Public read (301 redirect only) |
| **`pharmacy_memberships`** | Maps users to pharmacies (supports ownership transfer & optional staff) | `id` (`uuid`), `pharmacy_id` (`uuid`), `user_id` (`uuid`), `member_role` (`enum: owner, admin, staff`), `is_active` (`bool`), `effective_from` (`timestamptz`), `effective_to` (`timestamptz`, nullable), `created_at` | PK: `id`; FKs: `pharmacy_id`, `user_id`; Partial Unique: `(pharmacy_id, user_id) WHERE is_active = true`; Index: `user_id` | Standard role terminology (`AUD-DB-05`): registration creates base `user_profiles` row; onboarding grants `pharmacy_memberships.member_role = 'owner'` |

### 2.2 Applications, Licences & Multi-Pharmacist History

| Table | Purpose | Key Columns & Types | PK / FKs / Unique / Indexes | Sensitive Fields & Retention |
| :--- | :--- | :--- | :--- | :--- |
| **`pharmacy_applications`** | Onboarding / re-verification / ownership-transfer submissions | `id` (`uuid`), `pharmacy_id` (`uuid`), `application_type` (`enum: initial_onboarding, re_verification, ownership_transfer, closure`), `submitted_by` (`uuid`), `payload_snapshot` (`jsonb`), `status` (`enum`), `submitted_at`, `reviewed_by` (`uuid`), `reviewed_at`, `decision_note` (`text`) | PK: `id`; FKs: `pharmacy_id`, `submitted_by`, `reviewed_by`; Index: `(status, submitted_at)` | `decision_note` private (Super Admin + own pharmacy only) |
| **`pharmacy_licences`** | Drug licences per pharmacy (tracks Rule 63 retention fee cycle) | `id` (`uuid`), `pharmacy_id` (`uuid`), `form_type` (`enum: form_20, form_21, form_20b, form_21b, other`), `licence_number` (`text`), `licence_holder_name` (`text`), `issued_on` (`date`), `retention_due_on` (`date`), `verification_status` (`enum: pending, verified, needs_correction, rejected, retention_overdue, suspended, cancelled`), `document_id` (`uuid`), `verified_by` (`uuid`), `verified_at`, `is_current` (`bool`) | PK: `id`; Unique: `(pharmacy_id, id)`; **Composite FK:** `(pharmacy_id, document_id)` → `documents(pharmacy_id, id)`; Index: `lower(licence_number)` (conflict check, NOT hard unique so disputes can be flagged!) | Private scan in `document_id`. **Public Visibility (`AUD-SEC-05`):** Show verified current licence normally; for `retention_overdue`, `suspended`, or `cancelled` show **neutral status/warning badge** (*do not hide silently or show as active/verified*); never expose scan URLs or internal notes |
| **`pharmacist_registry`** *(AUD-DB-04)* | **Minimal global registration index** (admin-curated only; zero pharmacy access to other stores' PII) | `id` (`uuid`), `normalized_uppc_no` (`text`), `registry_status` (`enum: unverified, verified, flagged`), `last_checked_at` (`timestamptz`, nullable) | PK: `id`; Unique: `normalized_uppc_no` | Holds **no** photo, name, or pharmacy contact — strictly used server-side / by `super_admin` to detect duplicate active UPPC numbers without exposing another store's PII |
| **`pharmacy_pharmacist_assignments`** *(AUD-DB-04)* | **Tenant-owned** pharmacist identity, photo ref, lawful-basis record & temporal history (`effective_from`/`effective_to`) | `id` (`uuid`), `pharmacy_id` (`uuid`), `registry_id` (`uuid`, nullable — server-linked), `full_name` (`text`), `qualification` (`text`), `uppc_registration_no` (`text`), `registration_valid_until` (`date`, nullable), `assignment_role` (`enum: primary, shift, relief`), `duty_timings` (`text`, nullable — optional/unverified), `photo_doc_id` (`uuid`, nullable — initially in `private_docs`!), `public_photo_doc_id` (`uuid`, nullable — promoted post-approval!), `lawful_basis_type` (`enum: consent, statutory_obligation, pending_legal_review`), `notice_acknowledged_at` (`timestamptz`), `verification_status` (`enum: pending, verified, needs_correction, rejected`), `effective_from` (`date`), `effective_to` (`date`, nullable), `is_active` (`bool`), `verified_by` (`uuid`), `verified_at` | PK: `id`; Unique: `(pharmacy_id, id)`; **Composite FKs:** `(pharmacy_id, photo_doc_id)` & `(pharmacy_id, public_photo_doc_id)` → `documents(pharmacy_id, id)`; Index: `(pharmacy_id, is_active)`, `(lower(uppc_registration_no), is_active)` (**non-leaking conflict check**) | **Strict Tenant Isolation:** Pharmacy A cannot read or overwrite Pharmacy B's pharmacist name, photo, or attestation. Duplicate UPPC raises a boolean/count conflict flag in Super Admin queue **without exposing the other pharmacy's PII**. History retained via `effective_to`; anonymize PII on verified DPDP erasure. |

### 2.3 Medicine Catalogue & Stock Snapshots

| Table | Purpose | Key Columns & Types | PK / FKs / Unique / Indexes | Notes & `OQ-21` Options |
| :--- | :--- | :--- | :--- | :--- |
| **`medicine_categories`** | Platform-wide category taxonomy | `id` (`uuid`), `name` (`text`), `slug` (`text`), `is_active` (`bool`) | PK: `id`; Unique: `slug` | Managed by Super Admin |
| **`medicines`** | Shared curated catalogue *(Option A — see `OQ-21`)* | `id` (`uuid`), `category_id` (`uuid`), `brand_name` (`text`), `generic_name` (`text`), `manufacturer` (`text`), `dosage_form` (`text`), `strength` (`text`), `is_verified_master` (`bool`) | PK: `id`; FK: `category_id`; Trigram index on `brand_name`, `generic_name` | Neutral info only (no cure claims) |
| **`pharmacy_medicines`** | Pharmacy's own medicine listing (supports **Option A** shared ref OR **Option B** custom per-pharmacy entry) | `id` (`uuid`), `pharmacy_id` (`uuid`), `medicine_id` (`uuid`, nullable), `custom_brand_name`, `custom_generic_name`, `custom_manufacturer`, `mrp_optional` (`numeric`, nullable), `ptr_optional` (`numeric`, nullable — hospital only if enabled), `ptc_optional` (`numeric`, nullable — hospital only if enabled), `is_active` (`bool`) | PK: `id`; **Unique: `(pharmacy_id, id)`** (target for composite FKs); FKs: `pharmacy_id`, `medicine_id`; Index: `(pharmacy_id, is_active)` | Optional hospital PTR/PTC kept nullable & feature-flagged pending `OQ-05` |
| **`stock_records`** | **Private mutable draft** stock per pharmacy | `id` (`uuid`), `pharmacy_id` (`uuid`), `pharmacy_medicine_id` (`uuid`), `availability_status` (`enum: in_stock, low_stock, out_of_stock`), `quantity_optional` (`int`, nullable — pending `OQ-07`), `updated_by` (`uuid`), `updated_at` | PK: `id`; Unique: `(pharmacy_medicine_id)`; **Composite FK (`AUD-DB-03`):** `(pharmacy_id, pharmacy_medicine_id)` → `pharmacy_medicines(pharmacy_id, id)`; CHECK `quantity_optional >= 0` | Private until explicitly published |
| **`stock_publication_snapshots`** *(AUD-DB-02)* | Immutable **publication header** proving periodic updates | `id` (`uuid`), `pharmacy_id` (`uuid`), `published_by` (`uuid`), `published_at` (`timestamptz`), `item_count` (`int`), `is_current` (`bool`) | PK: `id`; **Unique: `(pharmacy_id, id)`**; **Partial Unique (`AUD-DB-02`):** `UNIQUE (pharmacy_id) WHERE is_current = true`; FKs: `pharmacy_id`, `published_by`; Index: `(pharmacy_id, published_at DESC)` | Server-generated UTC timestamp; **append-only**. Atomic publish locks `pharmacies` row (`FOR UPDATE`), flips prior `is_current = false`, inserts new `is_current = true` in one transaction |
| **`stock_snapshot_items`** *(AUD-DB-01)* | Frozen rows published for public view | `id` (`uuid`), `pharmacy_id` (`uuid`), `snapshot_id` (`uuid`), `pharmacy_medicine_id` (`uuid`), `availability_status`, `quantity_optional` | PK: `id`; **Unique:** `(snapshot_id, pharmacy_medicine_id)`; **Composite FKs:** `(pharmacy_id, snapshot_id)` → `stock_publication_snapshots(pharmacy_id, id)` & `(pharmacy_id, pharmacy_medicine_id)` → `pharmacy_medicines(pharmacy_id, id)`; Index: `(pharmacy_id, snapshot_id)` | Direct `pharmacy_id` enables index-backed RLS without joins; **immutable** post-insert; public reads only `is_current = true` snapshot of `approved_active` pharmacies |

### 2.4 Documents, Moderation, Privacy & Platform Ops

| Table | Purpose | Key Columns & Types | PK / FKs / Indexes | Sensitive Fields & Retention |
| :--- | :--- | :--- | :--- | :--- |
| **`documents`** | Metadata linking private/public Storage objects | `id` (`uuid`), `pharmacy_id` (`uuid`), `bucket` (`enum: public_media, private_docs`), `object_path` (`text`), `doc_category` (`enum: licence_scan, pharmacist_photo_pending, pharmacist_photo_approved, storefront_image, ownership_proof, other`), `mime_type` (`text`), `size_bytes` (`int`), `uploaded_by` (`uuid`), `is_deleted` (`bool`), `created_at` | PK: `id`; **Unique: `(pharmacy_id, id)`** (target for composite FKs); FKs: `pharmacy_id`, `uploaded_by`; Unique: `(bucket, object_path)` | Private path prefixed `pharmacy_id/`. Unapproved photos live in `private_docs` (`pharmacist_photo_pending`); server promotes to `public_media` (`pharmacist_photo_approved`) **only post-approval** |
| **`complaints`** | Public complaints / correction requests | `id` (`uuid`), `ticket_code` (`text`), `pharmacy_id` (`uuid`), `category` (`enum`), `description` (`text`), `reporter_contact_optional` (`text`), `status` (`enum: open, under_review, resolved, dismissed`), `assigned_to` (`uuid`), `resolution_note` (`text`), `created_at`, `resolved_at` | PK: `id`; Unique: `ticket_code`; Index: `(status, created_at)` | `reporter_contact_optional` private; rate-limited |
| **`privacy_requests`** | DPDP access / export / correction / erasure tracker | `id` (`uuid`), `request_code` (`text`), `requester_type` (`enum`), `target_user_or_pharmacist_ref` (`uuid`), `request_type` (`enum: export, correction, erasure`), `status` (`enum`), `legal_hold_reason` (`text`, nullable), `processed_by` (`uuid`), `created_at`, `closed_at` | PK: `id`; Unique: `request_code`; Index: `(status, created_at)` | Restricted to `super_admin` + requester's own status view |
| **`audit_logs`** | **Append-only** immutable security & admin log | `id` (`uuid`), `actor_user_id` (`uuid`, nullable — tombstone on erasure), `actor_role` (`text`), `pharmacy_id` (`uuid`, nullable), `action` (`text`), `entity_type` (`text`), `entity_id` (`uuid`), `summary` (`jsonb` — no secrets/PII dump), `ip_hash` (`text`, nullable), `created_at` | PK: `id`; Index: `(pharmacy_id, created_at DESC)`, `(actor_user_id, created_at DESC)`, `(action, created_at DESC)` | **No `UPDATE`/`DELETE` via app roles** |
| **`platform_settings`** | Configurable non-hardcoded settings | `key` (`text`), `value` (`jsonb`), `updated_by` (`uuid`), `updated_at` | PK: `key` | Holds `stale_stock_days` (`7`), `enable_hospital_ptr_ptc` (`false`), support contact, maintenance banner |

---

## 3. Unresolved Business-Decision Options (`OQ-21`, `OQ-05`, `OQ-07`, `OQ-20`, `OQ-22`)

| Decision | Option A | Option B | Architectural Consequence |
| :--- | :--- | :--- | :--- |
| **`OQ-21` Catalogue Ownership** | Shared curated `medicines` master list (Super Admin maintains) | Isolated per-pharmacy custom entries | Proposed schema **supports both** via nullable `medicine_id` + custom fields; Option A enables cleaner statewide medicine search, Option B speeds initial onboarding. |
| **`OQ-05` Hospital PTR/PTC** | Include in MVP | Defer to Phase 2 | Kept nullable + behind `platform_settings.enable_hospital_ptr_ptc` feature flag. |
| **`OQ-07` Stock Granularity** | Status bands only (`In`/`Low`/`Out`) | Status + exact integer quantity | `quantity_optional` is nullable; UI toggles cleanly once confirmed. |
| **`OQ-20` Multi-Pharmacist** | Enabled at launch | Single active pharmacist UI | Temporal `pharmacy_pharmacist_assignments` supports **both** cleanly without migration rewrite later. |
| **`OQ-22` Retention Periods** | Legal-counsel-defined fixed years | Indefinite archive until counsel sets policy | **No hard-coded statutory retention years invented** — soft-delete/archive flags await counsel schedule. |

---

## 4. Critical Integrity Rules
- **Composite Foreign-Key Tenant Isolation (`AUD-DB-03`):** Every tenant-owned cross-table reference (`document_id`, `storefront_image_doc_id`, `photo_doc_id`, `public_photo_doc_id`, `pharmacy_medicine_id`, `snapshot_id`) uses a composite foreign key including `pharmacy_id` pointing to `UNIQUE (pharmacy_id, id)`. Even an application bug cannot link Pharmacy A's record to Pharmacy B's document or medicine.
- **Duplicate/Ghost Pharmacist Detection (`AUD-DB-04`):** `pharmacy_pharmacist_assignments` holds all tenant PII strictly isolated per pharmacy. A minimal admin-only `pharmacist_registry` index + active assignment query flags duplicate active UPPC numbers in Super Admin's conflict queue **without** exposing another pharmacy's name, photo, or contact details.
- **Concurrency-Safe Stock Publication (`AUD-DB-02`):** Partial unique index `UNIQUE (pharmacy_id) WHERE is_current = true` plus row-level lock (`SELECT ... FROM pharmacies WHERE id = $1 FOR UPDATE`) inside a single PostgreSQL transaction prevents concurrent publishes from creating two live snapshots. On failure, the transaction rolls back completely.
- **Ownership Transfer Safety:** Incoming owner receives a **new** `pharmacy_memberships` row only after Super Admin approves `ownership_transfer`; outgoing owner's `is_active` is flipped to `false` (`effective_to = now()`), blocking access instantly while preserving prior `audit_logs` and stock snapshots. **Private historical documents from the prior owner are never silently exposed** — only approved records carry forward per transfer review.
