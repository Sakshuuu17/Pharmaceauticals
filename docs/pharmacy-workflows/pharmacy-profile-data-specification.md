# Pharmacy Profile Data Specification — PharmaSite (Phase 2D)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2D.0 — Planning Only  
**Date:** December 24, 2026  

---

## 1. Field-Level Specification (`public.pharmacies` & Related Entities)

| Field | Data Type | Required? | Who Can Read | Who Can Modify | Publicly Visible? | Validation & Audit |
| :--- | :--- | :---: | :--- | :--- | :---: | :--- |
| `id` | `uuid` | Yes (auto) | Members, Admin/Reviewer, Public view | System only | Yes (in view) | UUID v4 |
| `slug` | `text` | Yes | Public (if active/suspended/closed), Members, Admin | System on create; `super_admin` slug change (logs `pharmacy_slug_history`) | **Yes** | `^[a-z0-9]+(?:-[a-z0-9]+)*$`, 3–100 chars |
| `legal_name` | `text` | Yes | Members, Admin/Reviewer | `owner`/`admin` in `draft`/`needs_correction`; post-approval requires `re_verification` + `super_admin` | **No** *(omitted from `public_pharmacy_profiles`)* | Trimmed 2–200 chars; audited |
| `display_name` | `text` | Yes | Public (if eligible), Members, Admin | `owner`, `admin` (via column-level `UPDATE` or server route) | **Yes** | Trimmed 2–200 chars; audited |
| `pharmacy_type` | `pharmacy_type` (`retail` \| `hospital`) | Yes | Public (if eligible), Members, Admin | `owner`/`admin` in `draft`; `super_admin` post-approval | **Yes** | Enum check; hospital PTR/PTC remains gated (`OQ-05`) |
| `status` | `pharmacy_status` | Yes | Public (active/suspended/closed only), Members, Admin | **Server / `super_admin` only** (`AUD-2B-01`) | **Yes** (filtered) | State machine enforced server-side + audited |
| `address_line` | `text` | Yes | Public (if `approved_active`), Members, Admin | `draft`/`needs_correction` (`owner`/`admin`); post-approval via `re_verification` | **Yes** (only `approved_active`) | 5–300 chars; audited |
| `district` | `text` | Yes | Public (if `approved_active`), Members, Admin | Same as `address_line` | **Yes** (only `approved_active`) | UP district allowlist/string 2–100 chars |
| `city` | `text` | Yes | Public (if `approved_active`), Members, Admin | Same as `address_line` | **Yes** (only `approved_active`) | 2–100 chars |
| `pincode` | `text` | Yes | Public (if `approved_active`), Members, Admin | Same as `address_line` | **Yes** (only `approved_active`) | `^[1-9][0-9]{5}$` |
| `public_phone` | `text` | Optional | Public (if `approved_active`), Members, Admin | `owner`, `admin` | **Yes** (only `approved_active`) | Validated Indian phone / 10–15 digits |
| `public_email` | `text` | Optional | Public (if `approved_active`), Members, Admin | `owner`, `admin` | **Yes** (only `approved_active`) | Valid email ≤254 chars |
| `operating_hours` | `jsonb` | Yes (`{}`) | Public (if `approved_active`), Members, Admin | `owner`, `admin` | **Yes** (only `approved_active`) | Strict Zod schedule schema |
| `storefront_image_doc_id` | `uuid` | Optional | Members, Admin; public view exposes `object_path` | **Server promotion only** (`public_media`, `AUD-SEC-01`) | **Yes** (`object_path` only) | Composite FK `(id, storefront_image_doc_id)` |
| `pharmacy_licences` (`issued_on`, `retention_due_on`, `document_id`) | `date` / `uuid` | Yes | Members, Admin/Reviewer | `owner`/`admin` insert `pending`; `super_admin` verifies | **No** (`public_pharmacy_licences` omits dates & `document_id`) | `retention_due_on >= issued_on`; audited |

---

## 2. Role Boundaries Summary
- **`staff`:** Read-only on pharmacy profile & licences in Phase 2D; **cannot** edit profile, submit onboarding, or upload/delete documents.
- **`admin`:** Can edit non-legal profile fields (`display_name`, `public_phone`, `public_email`, `operating_hours`), upload private pending documents, and submit/resubmit onboarding applications.
- **`owner`:** All `admin` capabilities plus initiating `re_verification` requests (legal name/address changes) and future ownership-transfer/pause requests.
- **`support_reviewer`:** Read-only access to profiles, applications, and ≤300s signed URLs for review triage; cannot mutate statuses or verify licences.
- **`super_admin`:** Full verification, approval, rejection, correction request, suspension, and `public_media` promotion authority (with mandatory `audit_logs` recording).
