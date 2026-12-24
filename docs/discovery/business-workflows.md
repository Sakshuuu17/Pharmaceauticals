# Business Workflows — PharmaSite

**Document Status:** Draft — Phase 0 Discovery  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.0  

All 13 core operational workflows are documented below with primary steps, actors, state transitions, and exception paths.

---

## Pharmacy Lifecycle State Overview

```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> PendingReview: Submit for Review
    PendingReview --> NeedsCorrection: Reviewer Requests Changes
    NeedsCorrection --> PendingReview: Resubmit
    PendingReview --> Rejected: Reject with Reason
    PendingReview --> ApprovedActive: Approve & Publish
    ApprovedActive --> ReVerificationRequired: Key Identity/Licence/Pharmacist Changed
    ReVerificationRequired --> ApprovedActive: Verified
    ApprovedActive --> Suspended: Suspend with Reason
    Suspended --> ApprovedActive: Reactivate after Resolution
    Rejected --> PendingReview: Re-apply (if permitted)
```

---

## 1. Pharmacy Registration
**Actor:** Prospective Pharmacy Admin  
**Precondition:** None (public signup).
1. User navigates to `/register` and enters email, password, and contact name.
2. System validates input (password strength, valid email, rate limit) and creates Supabase Auth user.
3. System sends email verification link.
4. User verifies email and signs in; role is initialized as `pharmacy_admin` with **no** public pharmacy listing yet.
5. System redirects user to onboarding wizard.
- **Exceptions:** Duplicate email (show generic safe message without leaking account status); unverified email (block submission until verified); bot spam (rate limit / CAPTCHA challenge if needed).

## 2. Information Submission (Onboarding)
**Actor:** Pharmacy Admin  
**Precondition:** Verified `pharmacy_admin` account.
1. Step 1 — Basic Identity: Pharmacy legal name, display name, type (Retail / Hospital if enabled), premises address, district (UP 75), city, PIN, public contact phone/email, operating hours.
2. Step 2 — Licence Details: Licence holder name, form type (Form 20 / 21 / etc.), licence number, issue date, retention/expiry date, private document upload (PDF/JPG/PNG ≤ 5 MB).
3. Step 3 — Appointed Pharmacist: Full name, qualification, UPPC registration number, photo upload, optional duty hours, **DPDP consent attestation checkbox**.
4. Step 4 — Review & Submit: System checks all mandatory fields and documents, generates unique URL slug, sets status to `pending_review`, locks submitted compliance snapshot from silent tampering, writes audit log, and alerts Super Admin queue.
- **Exceptions:** Missing required documents (block submission, highlight missing items); oversized or disallowed file MIME type (reject with clear guidance); duplicate licence number flagged for manual Super Admin review (never silently overwrite another pharmacy's record).

## 3. Licence Verification
**Actor:** Super Admin  
**Precondition:** Pharmacy submission in `pending_review` or `re_verification_required`.
1. Super Admin opens pharmacy submission in review queue.
2. System generates a **short-lived signed URL (≤ 5 min)** for the private licence scan.
3. Super Admin cross-checks licence number, firm name, holder name, address, and validity/retention date against uploaded document and official UP FSDA records (manually, as no official API is confirmed).
4. Super Admin records status (`verified`, `needs_correction`, `rejected`, or `expired`), reviewer note, and timestamp.
5. Audit log records reviewer ID, action, and timestamp.
- **Exceptions:** **Expired licence** → mark `expired`, block approval/publication, notify Pharmacy Admin; **Unreadable/missing scan** → mark `needs_correction` with specific instructions; **Suspected forgery** → reject, optionally flag/suspend account, log internal escalation note.

## 4. Pharmacist Verification
**Actor:** Super Admin  
**Precondition:** Pharmacist entry submitted.
1. Super Admin reviews full name, qualification, UPPC registration number, consent attestation, and photo quality.
2. Super Admin manually cross-checks UPPC registration via `https://apps.uppc.in/online/` (if available).
3. Super Admin records status (`verified`, `needs_correction`, or `rejected`) with note and timestamp.
4. Audit log records the decision.
- **Exceptions:** **Pharmacist change / resignation** → Pharmacy Admin submits replacement pharmacist record (previous record archived with `effective_to` date, never hard-deleted); public profile flags `Pending Re-verification` until Super Admin verifies the new pharmacist; **Blur/inappropriate photo** → mark `needs_correction`.

## 5. Pharmacy Approval or Rejection
**Actor:** Super Admin  
**Precondition:** Licence and pharmacist review completed.
1. **Approve:** Available only when mandatory profile fields, active licence, and pharmacist are verified. Super Admin clicks **Approve**. Status transitions to `approved_active`; audit log recorded; welcome/confirmation email sent with public URL and QR link.
2. **Reject:** Super Admin selects **Reject**, enters mandatory reason, status transitions to `rejected`, audit log recorded, email sent to Pharmacy Admin.
3. **Request Correction:** Status transitions to `needs_correction` with itemized feedback; Pharmacy Admin edits and resubmits.
- **Exceptions:** Attempt to approve with expired licence or missing pharmacist (blocked by server-side guard); accidental approval (Super Admin can suspend immediately with audit entry).

## 6. Public Profile Publication
**Actor:** System (triggered by Approval) / Pharmacy Admin (non-legal edits)
1. Upon `approved_active`, public view exposes curated non-sensitive fields at `/pharmacies/[slug]`.
2. Private documents, internal review notes, draft stock, and private owner contact remain strictly hidden.
3. System triggers cache revalidation for `/pharmacies/[slug]` and directory search.
4. Pharmacy Admin can now generate and print their billing-counter QR code pointing to `/pharmacies/[slug]`.
- **Exceptions:** Slug collision resolved deterministically at creation; minor display-name edits do **not** change the canonical slug so printed QR standees never break.

## 7. Medicine Catalogue Creation
**Actor:** Pharmacy Admin  
**Precondition:** Pharmacy exists (`approved_active` or `draft`/`pending_review` to prep before launch).
1. Pharmacy Admin navigates to **Medicines** in dashboard.
2. Searches/selects master category (managed by Super Admin).
3. Adds medicine entry: brand name, generic name/salt, manufacturer, dosage form/strength, optional notes (neutral, no cure claims).
4. Saves entry to pharmacy's private catalogue (scoped strictly to `pharmacy_id`).
- **Exceptions:** Duplicate medicine entry for same pharmacy (warn user); disallowed therapeutic/miracle-cure text (content moderation / terms enforcement).

## 8. Stock Updates & Publication
**Actor:** Pharmacy Admin  
**Precondition:** Pharmacy is `approved_active` with at least one medicine entry.
1. Pharmacy Admin updates availability (`In Stock`, `Low Stock`, `Out of Stock`) and optional quantity in **Draft** mode (individual edits or future CSV import).
2. Dashboard previews changes and shows warning if no publication occurred in last 7 days.
3. Pharmacy Admin clicks **"Publish Stock Update"**.
4. Server runs an **atomic DB transaction**: copies/commits draft stock to published snapshot, writes server UTC `published_at` timestamp, logs activity, and triggers on-demand page revalidation.
5. Public profile updates immediately with `Stock Last Updated: <IST timestamp>`.
- **Exceptions:** **Outdated stock (>7 days)** → public page displays amber warning banner (*"Stock last updated X days ago — verify directly with pharmacy"*), and Super Admin overdue queue flags the pharmacy; failed publish transaction rolls back cleanly with no half-published state.

## 9. Public Pharmacy Discovery
**Actor:** Public Visitor / Drug Inspector  
**Precondition:** None (no login).
1. **Direct QR Scan:** Scans counter QR → opens `/pharmacies/[slug]` directly on mobile → sees licence details, pharmacist details/photo, verification status, stock timestamp, and contact info.
2. **Directory Search:** Visits `/` or `/pharmacies` → filters by district/city/PIN or searches pharmacy/medicine name → opens matching profile.
- **Exceptions:** Pharmacy is suspended → public URL displays clear neutral *"Listing currently suspended/inactive"* notice instead of active badges; pharmacy not found → clean 404 page linking back to directory; stale stock → clear timestamp & disclaimer shown.

## 10. Information Correction
**Actor:** Public Visitor (reports issue) / Pharmacy Admin (requests edit) / Super Admin (reviews)
1. **Public Report:** Visitor uses Contact/Report Issue link on a pharmacy profile to flag wrong address, expired licence, wrong pharmacist, or misleading stock.
2. **Non-Critical Edit (e.g., hours, phone):** Pharmacy Admin updates directly; change logged in activity history; public page revalidated.
3. **Critical Legal Edit (firm name, licence number, premises address, pharmacist change):** Edit creates a pending change / triggers `re_verification_required` flag; Super Admin reviews and approves before verified badge restores.
- **Exceptions:** Malicious spam reports (rate-limited, reviewed before any punitive action).

## 11. Pharmacy Suspension & Reactivation
**Actor:** Super Admin  
**Precondition:** Active pharmacy (suspension) or suspended pharmacy (reactivation).
1. **Suspension:** Super Admin selects pharmacy, enters mandatory reason (e.g., expired licence, regulatory complaint, fraud report, repeated misrepresentation), confirms action.
2. Server sets status to `suspended`, writes immutable audit log, revalidates public pages (immediately removing from active directory & showing inactive notice on QR URL), notifies Pharmacy Admin.
3. **Reactivation:** After issue is resolved and supporting docs re-verified, Super Admin reactivates with reason note; audit log written; public page revalidated.
- **Exceptions:** Suspended Pharmacy Admin tries to publish stock (blocked server-side); cannot self-reactivate.

## 12. Account Recovery
**Actor:** Pharmacy Admin / Super Admin  
**Precondition:** Existing registered email.
1. User clicks **Forgot Password** on `/login` and enters email.
2. System returns generic success message (prevents email enumeration) and triggers rate-limited Supabase reset email.
3. User clicks time-limited token link, sets new strong password, and signs in.
4. System logs password-reset completion and optionally signs out other active sessions.
- **Exceptions:** Lost access to email AND MFA → manual escalated identity-verification recovery handled offline by authorized client admin + documented audit note (never bypass security casually).

## 13. Administrative Monitoring
**Actor:** Super Admin  
**Precondition:** Authenticated `super_admin` session with MFA.
1. Reviews Overview KPIs daily/weekly: pending approvals, expiring licences (30/60-day buckets), overdue stock (>7 days), suspended accounts, open complaint tickets, and duplicate/conflict flags.
2. Checks Audit Log for unusual events (repeated failed actions, unexpected role changes, rapid suspensions).
3. Exports/reviews overdue stock list for association outreach reminders.
4. Tracks platform health (uptime alerts, storage usage, backup status).
- **Exceptions:** Licence reaches expiry/retention date → automated status flag highlights pharmacy in Super Admin queue and warns Pharmacy Admin (and public page reflects `Expired` status if unresolved).

## 14. Ownership Transfer & Firm Reconstitution
**Actor:** Outgoing Owner / Incoming Owner / Super Admin  
**Precondition:** Existing `approved_active` pharmacy undergoes sale, partnership change, or legal reconstitution.
1. Outgoing Pharmacy Admin (or incoming owner via support ticket) submits ownership-transfer request with supporting proof and updated drug licence(s).
2. Super Admin places pharmacy into `re_verification_required` status (retaining historical audit trail and prior stock history — never overwriting past records silently).
3. Super Admin verifies new licence holder details and updated documents; transfers admin seat to verified incoming owner account (revoking outgoing admin session).
4. Audit log records old/new owner actor IDs, reason, and decision; public page revalidates.
- **Exceptions:** Disputed ownership claim → Super Admin suspends editing privileges pending legal documentation.

## 15. Voluntary Unpublication & Permanent Closure
**Actor:** Pharmacy Admin / Super Admin  
**Precondition:** `approved_active` pharmacy needs temporary pause or permanent shutdown.
1. **Temporary Unpublication (e.g., renovation/vacation):** Pharmacy Admin submits temporary pause with optional reopen date; public page displays neutral *"Temporarily Unpublished"* notice while preserving slug and history.
2. **Permanent Closure (licence surrender / shutdown):** Pharmacy Admin submits closure request; Super Admin confirms and archives pharmacy (`permanently_closed`). Public QR URL displays *"Permanently Closed"* notice (never silent 404 or fake active listing). Records retained per statutory/audit retention policy.
- **Exceptions:** Admin attempts to delete pharmacy directly to evade complaints or audit history → blocked; only Super Admin can archive/close.

## 16. Public Complaint & Correction Ticket Handling
**Actor:** Public Visitor / Super Admin / Pharmacy Admin  
**Precondition:** Visitor spots inaccurate, expired, or suspicious listing.
1. Visitor submits structured report (category, description, optional evidence) via pharmacy profile link. System rate-limits, validates, assigns unique ticket ID, and sets status `open`.
2. Super Admin triages ticket (`under_review`), cross-checks records, and notifies Pharmacy Admin for clarification if needed.
3. Resolution actions: dismiss with note, require correction (`needs_correction`), suspend (`suspended`), or update status. Ticket marked `resolved` with immutable audit log entry.
- **Exceptions:** Spam or abusive submissions (rate-limited + CAPTCHA challenge if needed; dismissed with note).

## 17. Data Export & Deletion Requests (DPDP Act, 2023)
**Actor:** Pharmacy Admin / Data Principal (e.g., departed pharmacist) / Super Admin  
**Precondition:** Authenticated export or verified identity deletion/correction request (target readiness before **13 May 2027**).
1. Requester submits access/export, correction, or erasure request.
2. For export: system prepares scoped package of requester's own records (never including other pharmacies' data or internal security notes).
3. For erasure: Super Admin verifies identity and checks whether statutory/audit retention applies. Non-retained personal data (e.g., departed pharmacist photo, personal email) is deleted; immutable audit log references are **anonymized** (replaced with non-PII tombstone ID) so audit integrity stays intact.
4. Request outcome, timestamp, and approver are logged.
- **Exceptions:** Request conflicts with active regulatory investigation or mandatory audit retention → legally explain partial retention and complete erasure of non-exempt fields.
