# Stakeholder Analysis — PharmaSite

**Document Status:** Draft — Phase 0 Discovery  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.0  

---

## 1. Stakeholder Overview Matrix

| Stakeholder | Category | Primary Goal | Power / Influence | Interest | Auth Required |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Public Visitor / Patient** | Primary End User | Find trustworthy pharmacies, verify licences/pharmacist, check published stock | Low (individual) / High (collective) | High | No (anonymous read-only) |
| **Pharmacy Admin** | Primary Platform User | Onboard store, maintain accurate profile, publish weekly stock, get QR code | Medium | High | Yes (`pharmacy_admin`) |
| **Super Admin** | Primary Operator | Verify submissions, govern quality, suspend bad actors, monitor audit trail | Very High | Very High | Yes (`super_admin`) |
| **Pharmacy Owner / Proprietor** | Business Stakeholder | Protect licence standing, minimize compliance friction, control staff access | High | High | Optional (may also be Pharmacy Admin) |
| **Appointed Registered Pharmacist** | Operational & Regulated Individual | Ensure accurate public display of name, UPPC number, and photo; protect personal data | Medium | High | Optional (Phase 2+; managed by Pharmacy Admin in MVP) |
| **Pharmacy Association Representatives** | Sponsor / Governance (Placeholder) | Drive member adoption, standardize public transparency, oversee verification standards | Very High | Very High | Optional (Super Admin or read-only reporting role) |
| **Regulatory Authorities / Drug Inspectors** | External Regulator | Instantly verify displayed licence, pharmacist, and stock timestamps via URL/QR | Very High | Medium–High | No (uses public no-login view) |
| **VinayakAI Engineering & Ops** | Delivery Partner | Build secure, maintainable, compliant-ready platform within approved scope | High (technical) | High | Dev/Staging only (no prod data browsing except authorized support) |
| **Legal & Regulatory Counsel** | Advisory Stakeholder | Verify primary UP FSDA circular, review T&C/Privacy/DPDP obligations | High (go/no-go) | Medium | No |

---

## 2. Detailed Core Role Profiles

### 2.1 Public Visitor (Unauthenticated)
- **Needs & Capabilities:**
  - Browse the pharmacy directory without creating an account.
  - Search pharmacies by name, locality, city, or district.
  - View complete individual pharmacy profiles (name, address, contact info, hours, licence disclosures, pharmacist details & photo, verification status).
  - Search medicines across published inventories.
  - View published stock availability and exact `last_updated_at` timestamps (with clear disclaimer that stock is not guaranteed live).
  - Access pharmacy pages directly by scanning a billing-counter QR code.
  - View About, Contact, Privacy Policy, and Terms & Conditions pages.
- **Restrictions:**
  - Cannot view unpublished/draft pharmacies, pending/rejected submissions, internal review notes, uploaded raw compliance documents (unless explicitly designated public), or other users' private contact data.
  - Cannot submit edits or access any dashboard route.

### 2.2 Pharmacy Admin (`pharmacy_admin`)
- **Needs & Capabilities:**
  - Register an account and complete pharmacy onboarding.
  - Submit and update drug licence details (Form 20/21/etc., licence holder name, validity/retention dates, supporting document uploads).
  - Submit and update appointed pharmacist details (full name, qualification, UPPC registration number, photo, duty hours if applicable).
  - Manage public pharmacy profile (display name, premises address, contact phone/email, opening hours, logo/storefront photo).
  - Manage the pharmacy's medicine catalogue (select from master list or add pharmacy entries, brand/generic/manufacturer fields as applicable).
  - Update medicine stock quantities/statuses and explicitly **publish** a stock snapshot (updating `last_updated_at`).
  - Generate and download printable QR codes / counter standees linking to the pharmacy's public page.
  - View their own pharmacy's activity history (edits, publications, verification decisions).
  - Manage account security (password change, password reset, MFA enrollment when enabled).
- **Restrictions:**
  - **Strict Tenant Isolation:** Must **never** read, list, infer, or modify any other pharmacy's private data, documents, drafts, or activity logs.
  - Cannot self-approve, self-verify licences, self-verify pharmacists, remove a suspension, or access Super Admin routes.
  - Cannot alter immutable audit logs.

### 2.3 Super Admin (`super_admin`)
- **Needs & Capabilities:**
  - View platform-wide overview metrics (total pharmacies, pending approvals, verified, suspended, stale stock counts).
  - Review new pharmacy registrations and submitted updates.
  - Approve or reject pharmacy profiles with mandatory reason notes.
  - Record verification outcomes for drug licences and pharmacist credentials (including verification date, reviewer, reference note, expiry tracking).
  - Suspend or reactivate pharmacy accounts (immediately hiding/marking public profile accordingly and logging the reason).
  - Manage platform user accounts (view, disable, reset workflows — never viewing plaintext passwords).
  - Manage master medicine categories and taxonomy.
  - Monitor stock publication freshness across pharmacies (identify overdue >7 days).
  - View searchable, immutable audit logs across administrative and pharmacy actions.
  - Manage platform settings (e.g., default stale-stock threshold, maintenance banner, support contact info).
- **Restrictions:**
  - Must operate under named individual accounts (no shared generic `admin@` logins).
  - Every sensitive action (approve, reject, verify, suspend, role change) must be recorded in the audit log with actor ID, timestamp, target, and reason.
  - MFA should be mandatory for Super Admin accounts in production.

---

## 3. Secondary Stakeholder Analysis

### 3.1 Pharmacy Owner / Proprietor
- **Key Concerns:** Protecting business reputation, avoiding licence suspension due to missed updates or incorrect listings, controlling whether their personal contact number is shown publicly vs business contact number, clarity on fees and data ownership.
- **Implication for Design:** Distinguish clearly between *private owner contact* (for verification/alerts) and *public store contact* (shown on storefront).

### 3.2 Appointed Registered Pharmacist
- **Key Concerns:** Mandatory public display of their full name, UPPC registration number, and photograph (personal data under India's DPDP Act, 2023). Risk of misuse of their registration number if publicly displayed without safeguards, or outdated display after they resign/transfer.
- **Implication for Design:** Include pharmacist consent attestation during onboarding, allow prompt "pharmacist changed / replaced" workflow, avoid exposing unnecessary personal data (e.g., never publish date of birth, home address, personal Aadhaar/PAN, or personal phone).

### 3.3 Association Representatives
- **Key Concerns:** Member adoption across urban and semi-urban UP districts, low technical literacy among older store owners, credibility with state authorities.
- **Implication for Design:** Clean Hindi-ready architecture (English MVP, i18n-friendly copy structure), mobile-first dashboard with minimal jargon, printable QR standee template.

### 3.4 Regulatory Authorities / Drug Inspectors
- **Key Concerns:** Fast, barrier-free verification during physical store inspections. They need instant clarity on: *Who is licensed? Who is the pharmacist? When was stock last updated?*
- **Implication for Design:** Above-the-fold summary card on `/pharmacies/[slug]` showing firm name, drug licence number(s), licence holder, premises address, pharmacist name/UPPC number/photo, and prominent `Stock Last Updated` badge. Fast load time on 3G/4G mobile networks.

---

## 4. RACI Summary (High-Level Operational Governance)

| Activity | Public | Pharmacy Admin | Association / Super Admin | Legal Counsel | VinayakAI |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Submit pharmacy profile & documents | — | **R / A** | I | — | — |
| Verify licence & pharmacist details | — | C | **R / A** | C (escalations) | — |
| Publish weekly stock update | — | **R / A** | I (monitors) | — | — |
| Approve / reject / suspend pharmacy | — | I | **R / A** | C (disputes) | — |
| View public pharmacy page via QR/URL | **R** | I | I | — | — |
| Maintain platform uptime & security | — | I | A (client) | — | **R** |
| Legal sign-off on regulatory disclosures | — | I | A | **R** | C |

*(R = Responsible, A = Accountable, C = Consulted, I = Informed)*
