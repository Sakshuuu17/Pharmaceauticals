# Assumptions & Open Questions — PharmaSite

**Document Status:** Draft — Phase 0 Discovery  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.0  

> **Policy:** VinayakAI **never invents client answers**. Unresolved decisions are explicitly tracked below with their blocking classification so they can be answered by the client and legal counsel before Phase 1/2 commitments.

---

## 1. Working Assumptions (To Be Confirmed)

| ID | Assumption | Impact if False |
| :--- | :--- | :--- |
| **ASM-01** | Fictional association identity (*UPICPA*) is used strictly for Phase 0 planning and demos; real client branding will be supplied before launch. | Branding, legal pages, domain, and ownership docs must be updated. |
| **ASM-02** | MVP is strictly **non-transactional** (no ordering, cart, payments, prescriptions, or delivery). | Adding e-commerce drastically expands scope, legal liability, and cost. |
| **ASM-03** | Each Pharmacy Admin account manages **one** licensed pharmacy outlet in MVP. | Multi-branch chains require a `memberships` many-to-many org model from Day 1. |
| **ASM-04** | Initial UI language is **English**, architected so Hindi (`hi`) can be added cleanly later. | If Hindi is mandatory for MVP launch, add i18n effort to Phase 1/2 estimate. |
| **ASM-05** | Manual human verification is used for drug licences and UPPC registrations (no official public API assumed). | Verification staffing & SLA must be planned. |
| **ASM-06** | Production will run on paid tiers (**Supabase Pro** + **Vercel Pro**), not free tiers. | Free tiers violate Vercel commercial ToS and lack Supabase backups / uptime guarantees. |
| **ASM-07** | Initial dataset contains clearly labelled **fictional/demo records only** until verified real pharmacy data is supplied. | Real licences must never be fabricated or mixed with unlabelled mock records. |

---

## 2. Open Questions Register

Classification Legend:
- **Critical before architecture** — Must be answered before locking DB schema, URL/domain architecture, and Phase 1 specs.
- **Critical before implementation** — Must be answered before writing production code, legal copy, or provisioning production billing.
- **Can be decided later** — Safe to confirm during or after MVP development.
- **Optional enhancement** — Nice-to-have for Phase 2+.

| ID | Question | Classification | Owner | Status |
| :--- | :--- | :--- | :--- | :---: |
| **OQ-01** | **Who is the actual commissioning client** (legal entity name, registered address, authorized signatory, GST/entity details)? | **Critical before architecture** | Client / VinayakAI | Open |
| **OQ-02** | **Who owns the platform, domain name, GitHub repository, Supabase project, and all stored data?** | **Critical before architecture** | Client / VinayakAI | Open |
| **OQ-03** | **Can we obtain the original signed PDF of `FSDA/OC/2026-27/3208`** (to confirm Oct 1 vs Oct 6 date, exact disclosure fields, and hospital definitions)? | **Critical before architecture** | Client + Legal Counsel | Open |
| **OQ-04** | **Are individual public pharmacy pages required** (e.g., `/pharmacies/[slug]`), and is a **shared platform domain acceptable** or do individual pharmacies legally require separate domains/subdomains? | **Critical before architecture** | Client + Legal Counsel | Open |
| **OQ-05** | **Will hospital-attached / in-patient pharmacies (with PTR/PTC disclosures) be included in MVP**, or Phase 2? | **Critical before architecture** | Client | Open |
| **OQ-06** | **What is the expected pharmacy count** at launch (Month 1), Month 6, and Month 12–24? | **Critical before architecture** | Client | Open |
| **OQ-07** | **What exact stock information must be published?** Status bands (`In Stock` / `Low Stock` / `Out of Stock`) vs exact integer quantities vs batch/MRP/PTR/PTC? | **Critical before architecture** | Client + Legal Counsel | Open |
| **OQ-08** | **Who will verify drug licences and pharmacist credentials** (dedicated client/association team, or outsourced operations)? | **Critical before implementation** | Client | Open |
| **OQ-09** | **Who will onboard pharmacies** (self-service registration, field staff assisted onboarding, or bulk association import)? | **Critical before implementation** | Client | Open |
| **OQ-10** | **Who provides official initial pharmacy data** (member CSV roster, or pharmacies submit from scratch)? | **Critical before implementation** | Client | Open |
| **OQ-11** | **How frequently must stock be updated** (confirm strict 7-day rule vs configurable threshold), and what happens automatically when a pharmacy goes overdue? | **Critical before implementation** | Client + Legal Counsel | Open |
| **OQ-12** | **Who maintains pharmacy information ongoing** (owner, appointed pharmacist, or authorized staff — do we need multiple staff logins per pharmacy)? | **Critical before implementation** | Client | Open |
| **OQ-13** | **What are the post-launch maintenance & billing responsibilities** (who pays Vercel Pro + Supabase Pro + domain/email, and what is the VinayakAI support SLA)? | **Critical before implementation** | Client / VinayakAI | Open |
| **OQ-14** | **What is the commercial monetization model** (association-sponsored free directory vs annual fee per pharmacy)? *(Billing remains offline for MVP.)* | **Can be decided later** | Client | Open |
| **OQ-15** | **Is bilingual English/Hindi UI required at MVP launch**, or acceptable as a Phase 1.5/2 enhancement? | **Can be decided later** | Client | Open |
| **OQ-16** | **Are CSV bulk stock imports required for MVP**, or can pharmacies start with manual dashboard entry? | **Can be decided later** | Client | Open |
| **OQ-17** | **Should automated email/WhatsApp reminders** notify pharmacies before weekly stock goes stale or licences near retention due dates? | **Optional enhancement** | Client | Open |
| **OQ-18** | **Should Phase 2 integrate with local pharmacy billing/POS software** (Marg, Vyapar, GoFrugal, etc.) for automated stock sync? | **Optional enhancement** | Client / VinayakAI | Open |
| **OQ-19** | **Should public pharmacy profiles include an interactive map pin / directions widget?** | **Optional enhancement** | Client | Open |
| **OQ-20** | **Do pharmacies need to list multiple registered pharmacists** (e.g., primary + shift/relief pharmacists) at launch? *(Data model recommended multi-pharmacist ready in Phase 0.5.)* | **Critical before architecture** | Client | Open |
| **OQ-21** | **Who owns the master medicine catalogue** (shared curated list maintained by Super Admin vs independent per-pharmacy entries)? | **Critical before architecture** | Client | Open |
| **OQ-22** | **What is the data retention period** for archived closed pharmacies, historical stock snapshots, and departed pharmacist records? | **Critical before implementation** | Client + Legal Counsel | Open |

---

## 3. Recommended Decision Gate Prior to Phase 1

Before authorizing **Phase 1 (System Architecture, Database Schema & UI/UX Design)**, VinayakAI recommends securing written answers to **`OQ-01` through `OQ-07`** at minimum, and confirming the signed copy of UP FSDA Circular **`FSDA/OC/2026-27/3208`**.
