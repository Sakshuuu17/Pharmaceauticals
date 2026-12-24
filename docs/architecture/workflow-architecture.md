# Workflow Architecture — PharmaSite

**Document Status:** Corrected — Phase 1.6 Approved Architecture Corrections (v1.1)  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.1  

Converts discovery workflows (`docs/discovery/business-workflows.md`) into technical state transitions, authorization gates, failure handling, and audit events.

---

## 1. Core Pharmacy Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> pending_review: Onboarding Submit
    pending_review --> needs_correction: Reviewer Feedback
    needs_correction --> pending_review: Resubmit
    pending_review --> rejected: Reject + Reason
    pending_review --> approved_active: Super Admin Approve
    approved_active --> re_verification_required: Core Legal/Licence/Pharmacist Edit
    re_verification_required --> approved_active: Re-verified
    approved_active --> temporarily_unpublished: Owner Request Approved
    temporarily_unpublished --> approved_active: Resume
    approved_active --> suspended: Super Admin Suspend
    suspended --> approved_active: Reactivate + Reason
    approved_active --> permanently_closed: Closure Approved
    suspended --> permanently_closed: Closure Approved
```

---

## 2. Technical Workflows

| # | Workflow | Trigger / Entry | Auth Check | Key Atomic Steps & DB Writes | Failure / Exception Handling | Audit Event |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Pharmacy Onboarding** | `POST /pharmacy/onboarding` | Verified email + `pharmacy_admin` | Validate profile, ≥1 licence + private doc, ≥1 pharmacist + attestation → create/update `pharmacies` (`pending_review`), `pharmacy_memberships` (`owner`), `pharmacy_applications` | Missing doc → `400`; duplicate licence/UPPC → flagged (non-blocking warning to admin queue); rollback on DB error | `onboarding.submitted` |
| **2** | **Application Review & Approval** | `POST /admin/applications/:id/decision` | `super_admin` + MFA | Check licence verified & not retention-overdue, ≥1 pharmacist verified → transition `pharmacies.status` (`approved_active` / `needs_correction` / `rejected`) → revalidate slug | Attempt approve with unverified licence → `409`; email failure logged without rolling back DB decision | `application.approved` / `.rejected` / `.correction_requested` |
| **3** | **Licence Verification** | `POST /admin/licences/:id/verify` | `super_admin` (+ opt. reviewer) | View private scan via ≤5-min signed URL → update `verification_status`, `verified_by`, `verified_at`; alert if `retention_due_on` passed | Expired/overdue → cannot mark `verified`; late-fee/deemed-cancelled flag surfaced | `licence.verified` / `.rejected` + `document.viewed` |
| **4** | **Pharmacist Management (`AUD-DB-04`, `AUD-SEC-01`)** | `POST /pharmacy/pharmacists` | Active member | Create **tenant-owned** `pharmacy_pharmacist_assignments` row (`effective_from`, `is_active = true`); upload pending photo to **`private_docs`** (never `public_media` directly); on replacement set prior `effective_to = today`, `is_active = false`. **Server promotes photo to `public_media` only after `super_admin` verification & lawful-basis check.** | Active UPPC found under another pharmacy → flag `conflict` in admin queue (**zero PII leaked to Pharmacy B**) | `pharmacist.added` / `.replaced` / `.verified` / `.photo_promoted` |
| **5** | **Medicine Catalogue** | `POST /pharmacy/medicines` | Active member | Link shared `medicine_id` (`OQ-21` Option A) or custom fields (Option B); neutral info only; hospital PTR/PTC saved only if flag enabled | Duplicate SKU for same pharmacy → `409`; reject promotional/cure claims via policy review | `medicine.created` / `.updated` |
| **6** | **Stock Update & Publish (`AUD-DB-01`, `AUD-DB-02`)** | `PUT /stock/draft` → `POST /stock/publish` | Active member + `approved_active` | Draft edits stay private in `stock_records`. Publish runs **single concurrency-safe DB transaction**: locks `pharmacies` row (`FOR UPDATE`), marks previous snapshot `is_current = false` (enforced by partial unique index `UNIQUE (pharmacy_id) WHERE is_current = true`), inserts `stock_publication_snapshots` (`now()` UTC) + `stock_snapshot_items` (with direct `pharmacy_id` & `UNIQUE (snapshot_id, pharmacy_medicine_id)`), updates `pharmacies.last_stock_published_at`, revalidates public page | Transaction failure or race conflict rolls back cleanly (zero half-published or dual-current lists); >7 days old displays **platform-safeguard stale banner** | `stock.published` |
| **7** | **Ownership Transfer** | `POST /requests/ownership-transfer` → Admin approve | `owner` initiates; `super_admin` + MFA executes | Submit proof doc → status `re_verification_required` → Super Admin reviews legal holder → **deactivates** old `pharmacy_memberships` (`is_active = false`, `effective_to = now()`), creates **new** `owner` membership for incoming user, revokes outgoing sessions | Disputed claim → pause edits; **old owner's private historical docs stay restricted unless explicitly carried forward** | `ownership.requested` / `.transferred` |
| **8** | **Voluntary Pause / Closure** | `POST /requests/status` → Admin approve | `owner` initiates; `super_admin` approves | Pause → `temporarily_unpublished` (neutral public notice, preserves slug). Permanent closure → `permanently_closed` (public QR shows *"Permanently Closed"*, archive retained per `OQ-22`) | Owner tries hard delete → blocked (`403`); preserves historical audit trail | `pharmacy.unpublished` / `.closed` |
| **9** | **Complaint Handling** | `POST /complaints` → Admin `PATCH` | Public (rate-limited); Admin triages | Assign `ticket_code`, status `open` → `under_review` → resolution (`resolved`/`dismissed`) optionally triggers `needs_correction` or `suspended` | Spam → rate limit + optional bot token | `complaint.created` / `.resolved` |
| **10** | **Suspension / Reactivation** | `POST /admin/pharmacies/:id/suspend` | `super_admin` + MFA | Mandatory reason → flip status → immediate `revalidatePath` removes from active search & displays neutral inactive banner on QR URL → blocks draft publishing server-side | Pharmacy cannot self-reactivate (`403`) | `pharmacy.suspended` / `.reactivated` |
| **11** | **DPDP Export / Deletion** | `POST /privacy-requests` → Admin `PATCH` | Requester verifies ID; `super_admin` executes | Export builds scoped JSON/CSV of requester's own PII only. Erasure deletes non-retained PII (e.g., departed photo) & **anonymizes** audit-log user references with tombstone IDs | Active legal hold / statutory retention → document partial retention reason clearly | `privacy_request.created` / `.completed` |

---

## 3. Asynchronous Jobs (Lightweight Future Scheduled Tasks)
- **Daily Retention-Date Check:** Flags `pharmacy_licences` approaching `retention_due_on` (60 / 30 / 7 days) or overdue.
- **Daily Stale-Stock Check:** Identifies `approved_active` pharmacies where `now() - last_stock_published_at > platform_settings.stale_stock_days` (default `7`) for dashboard KPIs & optional reminders (`OQ-17`).
- *Implementation deferred until Phase 2+; run safely via scheduled server endpoint or Supabase cron/Vercel Cron once approved.*
