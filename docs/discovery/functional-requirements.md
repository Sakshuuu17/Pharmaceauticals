# Functional Requirements — PharmaSite

**Document Status:** Draft — Phase 0 Discovery  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.0  

Priority Legend: **P0** = Mandatory for MVP | **P1** = High Priority (MVP+ / Fast Follow) | **P2** = Deferred / Optional Enhancement

---

## 1. Public Storefront (No Login Required)

| ID | Requirement | Description | Priority |
| :--- | :--- | :--- | :---: |
| **FR-PUB-01** | **Homepage** | Branded landing page explaining PharmaSite's purpose, quick pharmacy/medicine search bar, featured districts/categories, how QR verification works, and clear non-e-commerce / fictional-data (pre-launch) notices. | **P0** |
| **FR-PUB-02** | **Pharmacy Directory** | Paginated, browsable listing of all **approved & active** pharmacies. Never exposes pending, rejected, draft, or suspended pharmacies as active. | **P0** |
| **FR-PUB-03** | **Pharmacy Search** | Search pharmacies by name, drug licence number, or locality/landmark with debounced query and clear empty states. | **P0** |
| **FR-PUB-04** | **Location Filters** | Filter directory by **District** (UP 75 districts list), **City/Town**, and **PIN code**. Include optional filter for pharmacy type (Retail / Hospital — if enabled). | **P0** |
| **FR-PUB-05** | **Individual Pharmacy Profile (`/pharmacies/[slug]`)** | Complete dedicated public page displaying: pharmacy identity, verification badge, premises address, business contact info, opening hours, drug licence details, appointed pharmacist details & photo, published stock list, stock last-updated timestamp, and QR/share link. | **P0** |
| **FR-PUB-06** | **Medicine Search** | Search medicines by brand name, generic name/salt, or manufacturer across published pharmacy inventories (or within a specific pharmacy profile). | **P0** |
| **FR-PUB-07** | **Medicine Information** | Neutral informational view showing brand name, generic/salt, dosage form/strength, manufacturer, and category. No therapeutic cure claims or ordering buttons. | **P0** |
| **FR-PUB-08** | **Published Stock Display** | Show published medicine availability status (and quantity if configured) alongside a prominent **`Stock Last Updated: <date & time IST>`** badge. Display clear warning banner if stock is older than 7 days (*"Outdated — Last updated X days ago"*). **Explicit disclaimer: "Published stock is not guaranteed live inventory."** | **P0** |
| **FR-PUB-09** | **Pharmacist Details** | Display appointed registered pharmacist's full name, qualification, UPPC registration number, and approved photograph. Never expose personal phone, home address, DOB, or ID documents. | **P0** |
| **FR-PUB-10** | **Licence Details** | Display pharmacy legal name, licence holder name, licensed premises address, drug licence form(s) & number(s) (e.g., Form 20, Form 21), validity/retention date, and verification status (`Verified`, `Pending Re-verification`, `Expired`). | **P0** |
| **FR-PUB-11** | **Contact Information** | Display public store phone, public email (optional), full address, operating hours, and optional map link. | **P0** |
| **FR-PUB-12** | **QR-Code Access** | Visiting a pharmacy's canonical URL from a printed billing-counter QR code loads directly on mobile with zero login, OTP, or app-install walls. | **P0** |
| **FR-PUB-13** | **About Page** | Platform mission, how verification works, who operates the platform, and clear non-government / non-e-commerce disclosure. | **P0** |
| **FR-PUB-14** | **Contact Page** | Support/grievance contact details and optional inquiry form (rate-limited, anti-spam protected). | **P0** |
| **FR-PUB-15** | **Privacy Policy Page** | DPDP-aligned privacy notice explaining data collected (admins & pharmacists), purpose, retention, and grievance contact. | **P0** |
| **FR-PUB-16** | **Terms & Conditions Page** | Clear user & pharmacy terms, self-reported data disclaimers, acceptable use, and no-compliance-guarantee statement. | **P0** |
| **FR-PUB-17** | **Suspended / Deactivated Pharmacy Handling** | If a pharmacy is suspended or its licence expires, its QR URL must show a clear neutral notice (*"This pharmacy listing is currently inactive/suspended"*) rather than silently serving stale verified details. | **P0** |
| **FR-PUB-18** | **Hospital PTR/PTC Disclosure View** | Conditional module for hospital-attached pharmacies showing Manufacturer, Brand, Generic, PTR, PTC, and MRP *(pending OQ-05 confirmation)*. | **P2** |
| **FR-PUB-19** | **Hindi Language Support (i18n)** | Bilingual English/Hindi toggle for public storefront readability across UP. | **P2** |
| **FR-PUB-20** | **Structured Public Complaint / Correction Request** | Form on pharmacy profiles allowing visitors to report wrong address, expired licence, incorrect pharmacist, or misleading stock, generating a tracked ticket ID for Super Admin review. | **P0** |

---

## 2. Pharmacy Admin Dashboard (`pharmacy_admin`)

| ID | Requirement | Description | Priority |
| :--- | :--- | :--- | :---: |
| **FR-PH-01** | **Account Registration & Onboarding** | Guided multi-step onboarding wizard capturing pharmacy identity, premises address, business contact, owner/licence-holder details, drug licence(s), appointed pharmacist, and consent attestation. | **P0** |
| **FR-PH-02** | **Profile Management** | Edit public profile details (display name, operating hours, description, storefront image, public phone/email). Changes to core legal identity/address trigger re-verification flag. | **P0** |
| **FR-PH-03** | **Licence Management** | Add/update drug licence entries (Form 20, 21, etc.), licence number, licence holder name, issue date, retention/expiry date, and upload private supporting document (PDF/JPG/PNG). | **P0** |
| **FR-PH-04** | **Pharmacist Management (Multi-Pharmacist Ready)** | Support **one or more** registered pharmacists per pharmacy (e.g., primary + shift/relief pharmacists for extended-hours stores). Capture full name, qualification, UPPC registration number, photo upload, optional duty hours, and DPDP consent attestation. Retain history with `effective_from` / `effective_to` dates when replaced. | **P0** |
| **FR-PH-05** | **Medicine Catalogue Management** | Add, edit, archive, and search medicines specific to the pharmacy (linking to master category and capturing brand, generic/salt, manufacturer, form/strength). | **P0** |
| **FR-PH-06** | **Stock Management (Draft)** | Update availability status (`In Stock`, `Low Stock`, `Out of Stock`) and optional quantity as draft changes without immediately altering the public snapshot. | **P0** |
| **FR-PH-07** | **Explicit Stock Publication** | One-click **"Publish Stock Update"** action that snapshots/commits current stock to public view, stamps exact server-generated `published_at` timestamp, resets the 7-day freshness clock, and triggers public page revalidation. | **P0** |
| **FR-PH-08** | **Freshness Status Indicator** | Dashboard banner displaying days since last publication (*Current*, *Due Soon*, *Overdue >7 days*). | **P0** |
| **FR-PH-09** | **QR-Code Generation** | Generate and download high-resolution QR code (PNG/SVG) and printable counter-standee PDF/layout containing pharmacy name, canonical URL, and licence summary. | **P0** |
| **FR-PH-10** | **Activity History** | Read-only log showing actions performed for **this pharmacy only** (profile edits, document uploads, stock publications, verification decisions, status changes). | **P0** |
| **FR-PH-11** | **Account Security** | Change password, forgot-password email recovery, sign out all sessions, and MFA readiness (TOTP). | **P0** |
| **FR-PH-12** | **Bulk Stock CSV Import** | Upload CSV template to update draft stock quickly for pharmacies with large inventories. | **P1** |
| **FR-PH-13** | **Stock Publication History** | Read-only log of past stock publication snapshots (timestamp, actor, item count changed) providing evidence of periodic/weekly updates. | **P0** |
| **FR-PH-14** | **Voluntary Unpublication & Closure Request** | Allow Pharmacy Admin to request temporary unpublication (e.g., renovation) or permanent pharmacy closure, keeping historical records archived with clear public status notice. | **P1** |
| **FR-PH-15** | **Data Export & Deletion Request** | Allow Pharmacy Admin (and Data Principals via support/form) to request personal data export or erasure per DPDP Act, 2023 (readiness before **13 May 2027**). | **P1** |

---

## 3. Super Admin Dashboard (`super_admin`)

| ID | Requirement | Description | Priority |
| :--- | :--- | :--- | :---: |
| **FR-AD-01** | **Platform Overview** | Dashboard KPIs: total registered pharmacies, pending review, approved/active, suspended, licences expiring within 30 days, and pharmacies with overdue stock (>7 days). | **P0** |
| **FR-AD-02** | **Pharmacy Management** | Searchable, filterable table of all pharmacies (status, district, verification state, last stock update). Drill into full submission details. | **P0** |
| **FR-AD-03** | **Approval & Rejection Workflows** | Review pending onboarding submissions; approve for publication or reject with mandatory reason text and notification to Pharmacy Admin. | **P0** |
| **FR-AD-04** | **Licence Verification** | Inspect private licence documents via short-lived signed URLs; mark licence as `Verified`, `Needs Correction`, `Rejected`, or `Expired` with reviewer ID, timestamp, and internal note. | **P0** |
| **FR-AD-05** | **Pharmacist Verification** | Inspect pharmacist credentials & photo; mark as `Verified`, `Needs Correction`, or `Rejected` with reviewer ID, timestamp, and internal note. | **P0** |
| **FR-AD-06** | **Suspension & Reactivation** | Suspend an active pharmacy with mandatory reason (immediately removes active badge / displays inactive notice on public URL) and reactivate after resolution. | **P0** |
| **FR-AD-07** | **User Management** | View admin users, inspect associated pharmacy/role, disable/re-enable accounts, and initiate password resets. No plaintext password visibility; strict safeguard preventing accidental lockout of the last Super Admin. | **P0** |
| **FR-AD-08** | **Medicine Category Management** | Create, edit, and deactivate master medicine categories/tags used across the platform. | **P0** |
| **FR-AD-09** | **Stock Publication Monitoring** | Filter pharmacies by stock freshness (`Fresh ≤7 days`, `Overdue >7 days`, `Never Published`) to support outreach/compliance monitoring. | **P0** |
| **FR-AD-10** | **Audit Logs** | Searchable, filterable, **append-only / immutable** log of all security-relevant and administrative events (actor, role, action, target entity, before/after summary, IP/user-agent metadata where appropriate, timestamp). | **P0** |
| **FR-AD-11** | **Platform Configuration** | Manage configurable platform parameters (e.g., stale-stock threshold days defaulting to 7, support email/phone, maintenance banner, announcement banner). | **P0** |
| **FR-AD-12** | **Duplicate & Conflict Detection** | Automatically flag duplicate licence numbers, identical premises addresses, and the same active UPPC pharmacist registration appearing under multiple pharmacies for manual Super Admin review. | **P0** |
| **FR-AD-13** | **Complaint & Correction Ticket Queue** | Track public complaints/corrections (`open`, `under_review`, `resolved`, `dismissed`), assign notes, link to pharmacy/action taken, and maintain resolution audit trail. | **P0** |
| **FR-AD-14** | **DPDP Request Management** | Track and fulfill Data Principal access/correction/erasure requests with anonymization where legal/audit retention prevents hard deletion. | **P1** |

---

## 4. Backend, Security & Platform Controls

| ID | Requirement | Description | Priority |
| :--- | :--- | :--- | :---: |
| **FR-SEC-01** | **Authentication** | Supabase Auth with HTTP-only cookie sessions (`@supabase/ssr`), email verification, strong password policy, and MFA support (mandatory for `super_admin` in production). | **P0** |
| **FR-SEC-02** | **Authorization & RBAC** | Server-side enforcement of `public`, `pharmacy_admin`, and `super_admin` roles on every protected page, Server Action, and Route Handler. Never trust client-supplied role flags or `pharmacy_id`. | **P0** |
| **FR-SEC-03** | **Pharmacy-Level Tenant Isolation** | A `pharmacy_admin` must **never** access, modify, or infer another pharmacy's private rows, documents, drafts, or activity logs. | **P0** |
| **FR-SEC-04** | **Supabase Row Level Security (RLS)** | Enable RLS on **every** application table (default-deny). Policies enforce anonymous read only on explicitly published/public data, tenant scoping via `auth.uid()` membership, and Super Admin privileges via protected role table lookup. | **P0** |
| **FR-SEC-05** | **Secure Document Storage** | Store private compliance documents (licence scans, supporting certificates) in **private** Storage buckets with RLS policies and short-lived signed URLs. Store only approved public images (pharmacist photo, storefront logo) in public bucket with MIME/size validation. | **P0** |
| **FR-SEC-06** | **Secure Administrative Operations** | Verify `super_admin` role server-side before executing any privileged mutation; keep `SUPABASE_SERVICE_ROLE_KEY` strictly server-side (never bundled into client code). | **P0** |
| **FR-SEC-07** | **Audit Logging** | Immutable server-side audit writes for approvals, rejections, verifications, suspensions, reactivations, role changes, document deletions, and stock publications. | **P0** |
| **FR-SEC-08** | **Input Validation & Sanitization** | Strict server-side schema validation (e.g., `zod`) on all forms/APIs; file upload allowlists (MIME type + extension + max size); safe rendering preventing XSS and parameterized queries preventing SQLi. | **P0** |
| **FR-SEC-09** | **API Security & Rate Limiting** | Rate-limit auth endpoints, contact/grievance forms, file uploads, and heavy search endpoints. Return generic error messages without leaking stack traces, SQL errors, or internal IDs. | **P0** |
| **FR-SEC-10** | **Backup & Recovery Readiness** | Automated daily database backups (Supabase Pro), documented restore drill procedure, and versioned Git/migration recovery. | **P0** |
