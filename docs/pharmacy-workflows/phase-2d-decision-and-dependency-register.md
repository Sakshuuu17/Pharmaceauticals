# Phase 2D Decision & Dependency Register — PharmaSite

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2D.0 — Planning Only  
**Date:** December 24, 2026  

> **Policy:** Unresolved business and legal questions remain explicitly open. Provisional technical defaults are designed so Phase 2D can be built locally without locking unapproved legal conclusions.

---

## 1. Open Questions (`OQ-01`–`OQ-07`, `OQ-20`–`OQ-22`)

| ID | Decision Needed | Affected Functionality | Provisional Technical Design | Proceed Locally? | Required Approval |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **`OQ-01`** | Commissioning client legal entity & signatory | Platform Terms/Privacy controller attribution | Fictional planning identity only | **Yes** (before prod) | **Client** |
| **`OQ-02`** | Domain, GitHub, Supabase & data ownership | Production project billing & controller | Client owns prod once confirmed | **Yes** (before prod) | **Client** |
| **`OQ-03`** | Signed primary PDFs of UP FSDA `1 Oct 2026` directive & `6 Oct 2026` circular (`FSDA/OC/2026-27/3208`) | Mandatory disclosure fields & rules | Nullable optional fields; no statutory compliance claims | **Yes** (blocks launch) | **Client + Legal Counsel** |
| **`OQ-04`** | Shared platform domain (`/pharmacies/[slug]`) vs individual pharmacy domains | `pharmacies.slug` & `pharmacy_slug_history` | Shared domain + slug history | **Yes** (blocks launch) | **Client + Legal Counsel** |
| **`OQ-05`** | Hospital pharmacy PTR/PTC scope at launch | `pharmacy_type = 'hospital'` onboarding fields | `pharmacy_type` enum supported; PTR/PTC remains gated by `platform_settings` | **Yes** | **Client** |
| **`OQ-06`** | Infrastructure budget (Supabase Pro, Vercel Pro, Upstash Redis) | Production DB backups, WAF, rate limiting, storage limits | Local Supabase `5532x` + local rate-limiter adapter | **Yes** (blocks prod) | **Client (Budget)** |
| **`OQ-07`** | Stock granularity (bands vs exact counts) | Phase 2E stock UI | Not in Phase 2D scope | **Yes** | **Client + Legal Counsel** |
| **`OQ-20`** | Multiple pharmacists per pharmacy at launch | Phase 2E pharmacist module | Schema supports 1..N assignments | **Yes** | **Client** |
| **`OQ-21`** | Medicine catalogue ownership | Phase 2E/2F medicine module | Hybrid schema preserved | **Yes** | **Client** |
| **`OQ-22`** | Formal data retention periods for closed pharmacies & docs | Automated purge / `privacy_requests` | Soft-delete `is_deleted` flags only; zero hardcoded purge years | **Yes** (blocks prod purge) | **Client + Legal Counsel** |

---

## 2. Regulatory & Legal Separation
- **Confirmed Statutory Context:** Drugs and Cosmetics Act, 1940 / Drugs Rules, 1945 (Rule 63 five-year retention fee; post-2017 amendments flagged for counsel); Pharmacy Act, 1948 (Section 42); DPDP Act, 2023 & Rules (`G.S.R. 843(E)`, `G.S.R. 846(E)`, corrigendum `G.S.R. 892(E)`, `13 May 2027` eighteen-month commencement).
- **Secondary-Source Claims (Unverified):** Specific sub-clauses of `FSDA/OC/2026-27/3208` remain unverified until signed primary PDFs are obtained.
- **Platform Safeguards:** `private_docs` isolation, ≤300s signed URLs, magic-byte upload validation, and `super_admin` completeness review (never represented as government approval).
