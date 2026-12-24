# Client Profile — PharmaSite

**Document Status:** Draft — Phase 0 Discovery  
**Prepared By:** VinayakAI  
**Project Name:** PharmaSite  
**Date:** December 23, 2026  
**Version:** 1.0  

---

## 1. Engagement Overview

| Attribute | Details |
| :--- | :--- |
| **Project Name** | PharmaSite |
| **Agency / Delivery Partner** | VinayakAI |
| **Project Phase** | Phase 0 — Client Discovery & Business Analysis |
| **Project Type** | Production-grade commercial multi-pharmacy information, discovery, and compliance-readiness platform |
| **Target Geography** | Uttar Pradesh, India (all 75 districts — scalable statewide) |
| **Official GitHub Repository** | `https://github.com/Sakshuuu17/Pharmaceauticals.git` |
| **Official Supabase Project** | `https://flqlisjpwtfgykqnffrf.supabase.co` |
| **Local Workspace State** | Empty directory (not yet initialized as a Git repository; no code, dependencies, or migrations present) |

> **Isolation Mandate:** This is a completely new project. Only the GitHub repository and Supabase project listed above are authorized. No infrastructure, credentials, migrations, or code from any other project may be reused.

---

## 2. Fictional Planning Identity (Placeholder Only)

> **IMPORTANT — FICTIONAL DATA NOTICE:**  
> The actual commissioning client legal entity has **not yet been formally confirmed** in writing for this repository. For Phase 0 planning, documentation, and UX prototyping purposes, the following **fictional** pharmacy association identity is used. It must **never** be represented as a real registered body, and no fabricated licence numbers or pharmacist registrations may ever be presented as genuine.

| Field | Fictional Placeholder Value |
| :--- | :--- |
| **Planning Client Name** | *Uttar Pradesh Independent Chemists & Pharmacies Association (UPICPA)* — **[FICTIONAL]** |
| **Entity Type** | State-level pharmacy trade association / collective (placeholder) |
| **Headquarters (Placeholder)** | Lucknow, Uttar Pradesh, India |
| **Primary Mandate** | Support member retail pharmacies and hospital-attached pharmacies across Uttar Pradesh in establishing transparent, publicly accessible digital information pages and periodic stock disclosures |
| **Sample Fictional Drug Licence Format** | `UP/LKO/20/2026-DEMO-0001` — **[FICTIONAL — CLEARLY LABELLED DEMO ONLY]** |
| **Sample Fictional UPPC Registration Format** | `UPPC-DEMO-900001` — **[FICTIONAL — CLEARLY LABELLED DEMO ONLY]** |

---

## 3. Business Context

PharmaSite is intended to solve a practical, high-urgency operational need for pharmacies in Uttar Pradesh:

1. **Public Digital Transparency:** Following reported regulatory directives from the Uttar Pradesh Food Safety and Drug Administration (UP FSDA) regarding mandatory public pharmacy websites (see [regulatory-research.md](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/discovery/regulatory-research.md)), pharmacies across UP require an accessible, no-login public web presence displaying licensing details, registered pharmacist credentials, premises addresses, periodic stock updates, and QR-code access at the billing counter.
2. **Operational Manageability:** Most independent medical stores lack dedicated IT teams to build, host, secure, and maintain standalone websites. A unified multi-tenant platform lets each pharmacy manage its own verified storefront from a simple, mobile-friendly dashboard.
3. **Oversight & Trust:** A centralized Super Admin verification layer enables the platform operator (or association) to review onboarding submissions, verify supporting documents, suspend non-compliant or fraudulent listings, and maintain a clean audit trail.
4. **Strict Non-Transactional Scope (MVP):** PharmaSite is an **information, discovery, and disclosure platform** — **not** an e-pharmacy. It intentionally excludes online medicine ordering, cart/checkout, payment processing, prescription uploads, and doorstep delivery unless separately justified and legally reviewed.

---

## 4. Target Pharmacy Segments

| Segment | Description | Priority in MVP |
| :--- | :--- | :--- |
| **Retail Medical Stores (General Chemists)** | Standalone licensed retail pharmacies operating under Form 20 / Form 21 | **Primary (MVP)** |
| **Hospital-Attached / In-Patient Pharmacies** | Pharmacies operating inside or attached to private hospitals/nursing homes (subject to stricter reported PTR/PTC disclosure expectations) | **Secondary — Confirm Scope** *(see Open Question OQ-05)* |
| **Wholesale Distributors** | Entities operating under Form 20B / Form 21B | **Deferred** (out of MVP retail focus unless requested) |
| **Chain / Multi-Branch Pharmacies** | Organizations owning multiple licensed outlets under one brand | **Phase 2+ Consideration** (multi-branch RBAC deferred) |

---

## 5. Key Project Constraints & Principles

1. **No Fake Compliance Claims:** The platform must clearly state that it is a digital publishing and workflow tool; it **does not guarantee regulatory compliance**. Final compliance responsibility rests with each licensed pharmacy and its qualified legal advisor.
2. **No Login Barrier for Public Access:** Public pharmacy profiles, licence disclosures, pharmacist details, and published stock must be accessible without login, signup, or OTP walls.
3. **Strict Tenant Isolation:** A pharmacy administrator must **never** view, edit, or delete another pharmacy's private data, documents, or draft stock.
4. **Honest Stock Labelling:** Published stock is **not** real-time POS inventory. Every stock listing must prominently display its `last_updated_at` timestamp and a clear disclaimer.
5. **Phase 0 Boundary:** No code, dependencies, migrations, environment files, or Supabase changes are authorized until VinayakAI reviews and approves Phase 0.
