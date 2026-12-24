# Regulatory Research — PharmaSite (Uttar Pradesh & India)

**Document Status:** Final Phase 0.5 Regulatory Review Pass (v2.2)  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 2.2  

> [!IMPORTANT]
> **Legal Disclaimer:** This document is technical and business research prepared solely for discovery and planning. It does **not** constitute legal advice, and PharmaSite **cannot guarantee regulatory compliance**. Primary signed government notifications and current consolidated amendments must be inspected and approved by qualified Indian legal counsel prior to architecture lock and production launch.

---

## 1. Reported UP FSDA Directives (October 2026)

### 1.1 Instrument Tracking (Recorded Separately — Primary PDFs Not Obtained)

Secondary sources reference two October 2026 dates in connection with UP FSDA's pharmacy transparency mandate. **Without the signed primary documents, these are recorded separately rather than assumed to be contradictory:**

| Instrument Reference | Reported Date | Reported Effective Date | Verification Status |
| :--- | :--- | :--- | :--- |
| **Initial Directive / Order** *(exact separate reference number not verified)* | **1 October 2026** *(reported in some secondary summaries as an initial directive preceding the circular)* | **1 November 2026** *(reported)* | **Unverified — Primary PDF Not Obtained** |
| **Circular `FSDA/OC/2026-27/3208`** *(reported under UP FSDA Commissioner Dr. Roshan Jacob)* | **6 October 2026** *(reported in trade press & industry summaries)* | **1 November 2026** *(reported)* | **Unverified — Primary PDF Not Obtained** |

- **Current Finding:** Searches targeting `fsdaup.gov.in` and `site:up.gov.in` did **not** yield a downloadable signed primary PDF for either instrument.
- **Implication:** Until signed primary copies are obtained from UP FSDA or a District Drug Inspector, **do not** claim whether 1 October 2026 and 6 October 2026 refer to two separate related instruments, an amendment, or a secondary reporting error. All specific sub-clauses below remain **secondary-reported / unverified** pending inspection of the signed document(s).

### 1.2 Disclosure-by-Disclosure Status Matrix

| # | Reported Disclosure / Requirement | Classification | Applicable Segment | Verification Gap / Notes |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Pharmacy name and legal identity | **Secondary-Reported Directive** | Retail & Hospital | Verify exact wording in signed PDF |
| 2 | Drug licence number(s) (e.g., Form 20, 21; wholesale 20B, 21B) | **Secondary-Reported Directive** | Retail & Hospital | Confirm whether validity/retention dates must also be shown |
| 3 | Licence holder's / proprietor's name | **Secondary-Reported Directive** | Retail & Hospital | Confirm whether proprietor address must be public or only premises address |
| 4 | Licensed premises address | **Secondary-Reported Directive** | Retail & Hospital | Should match the address on the issued licence |
| 5 | Appointed pharmacist's full name | **Secondary-Reported Directive** | Retail & Hospital | Statutory supervision is separate (Pharmacy Act, 1948 Sec. 42) — see Sec. 2.2 |
| 6 | UP Pharmacy Council (UPPC) registration number | **Secondary-Reported Directive** | Retail & Hospital | Verify exact display & renewal-status expectation |
| 7 | Pharmacist photograph | **Secondary-Reported Directive (Unverified)** | Retail & Hospital | Requires primary PDF check **plus** DPDP legal review — see Sec. 3 |
| 8 | Medicine stock information | **Secondary-Reported Directive (Unverified)** | Retail & Hospital | **Exact quantities vs availability bands** (`In Stock`/`Low`/`Out`) remain **unverified** |
| 9 | Weekly stock updates (at least every 7 days) | **Secondary-Reported Directive (Unverified)** | Retail & Hospital | Pending primary PDF verification; *stale-data warning banner (>7 days)* is a **recommended platform safeguard**, **not** a confirmed statutory clause |
| 10 | Public access without login / OTP barrier | **Secondary-Reported Directive** | Retail & Hospital | Recommended platform design regardless |
| 11 | Website URL display at pharmacy premises | **Secondary-Reported Directive** | Retail & Hospital | Physical obligation of the pharmacy counter |
| 12 | QR-code access at billing counter | **Secondary-Reported Directive** | Retail & Hospital | Platform can generate printable QR codes linking to canonical pharmacy URL |
| 13 | Hospital: Manufacturer, Brand Name, Generic Name | **Secondary-Reported Directive (Hospital)** | Hospital / In-Patient | Confirm legal definition of "hospital pharmacy" in primary PDF |
| 14 | Hospital: PTR (Price to Retailer) & PTC (Price to Consumer) | **Secondary-Reported Directive (Hospital)** | Hospital / In-Patient | **Terminology unverified:** secondary sources predominantly define PTC as *Price to Consumer*; one source uses *Patient Trade Price*. Verify exact term in primary PDF |
| 15 | Pharmacist duty timings | **Unverified / Inconsistently Reported** | Optional / Verify | Mentioned only in a subset of secondary summaries |
| 16 | Shared platform domain vs individual pharmacy domain | **Unverified — Legal Review Required** | All | Primary PDF required to confirm whether `/pharmacies/[slug]` satisfies "a website" |
| 17 | Online ordering / e-commerce / payments | **Not Required (Excluded from MVP)** | Out of Scope | Adding transactions triggers separate legal liabilities |

---

## 2. Central & State Statutory Frameworks

### 2.1 Drugs and Cosmetics Act, 1940 & Drugs Rules, 1945

- **Primary Consolidation Caveat:** The **India Code** PDF commonly cited online for the Drugs and Cosmetics Act/Rules is consolidated **only up to 31 December 2016**. It **must NOT be treated as a complete statement of the law as of December 2026**. All post-2016 amendments must be verified against official eGazette notifications and current CDSCO compilations.
- **Retail Sale Licences:**
  - **Form 20:** Retail sale of drugs *other than* those specified in Schedules C, C(1), and X.
  - **Form 21:** Retail sale of drugs specified in Schedules C and C(1).
  - *(Wholesale equivalents are **Form 20B** and **Form 21B** — deferred from MVP retail focus.)*
- **Licence Duration vs Retention-Fee Requirement (Rule 63):**
  - Under the **Drugs and Cosmetics (Tenth Amendment) Rules, 2017** (**`G.S.R. 1337(E)`**, dated **27 October 2017**), Rule 63 was substituted to separate *duration* from *periodic financial retention*:
    - **Duration (Conditional Continued Validity — No Fixed 5-Year Renewal Cycle):** Licences issued in Forms **20, 20A, 20B, 20BB, 20F, 20G, 21, 21A, 21B, and 21BB** no longer follow a fixed five-year renewal cycle. Instead, **continued validity is conditional upon timely payment of the retention fee and absence of suspension or cancellation by the licensing authority**.
    - **Retention Fee (Rule 63(1)–(2)):** The licensee must deposit a **licence retention fee** (equivalent to the grant fee) **before the expiry of every succeeding five-year period** counted from the original date of issue.
    - **Late Fee & Deemed Cancellation (Rule 63(3)):** If unpaid by the due date, a late fee of **2% of the licence fee per month or part thereof** applies for a **maximum grace period of six months**; if still unpaid, the licence is **deemed cancelled**.
  - **Current-Law Verification Note:** No post-2017 repeal/further substitution of Rule 63 was verified during this pass. Legal counsel must confirm the **current text of Rule 63 and all subsequent Drugs Rules amendments through December 2026** via official eGazette / CDSCO sources.

### 2.2 Pharmacy Act, 1948 (Section 1(3), Chapter V & Section 42)

- **State Commencement Qualification (`Section 1(3)`):** Under Section 1(3) of the Pharmacy Act, 1948, **Chapters III, IV, and V** do not automatically take effect nationwide on enactment; they come into force in a State from the date appointed by the State Government via Official Gazette notification.
- **Section 42 (Chapter V — Dispensing by Unregistered Persons):** Section 42(1) restricts **dispensing by unregistered persons**: on or after the appointed date, no person other than a registered pharmacist may compound, prepare, mix, or dispense any medicine on the prescription of a medical practitioner (subject to statutory exceptions such as a medical practitioner dispensing to their own patients). *(Note: The original words requiring "direct and personal supervision" were omitted in 1960.)*
- **Eight-Year Statutory Backstop (1 September 1984):** Section 42(1) contains a proviso stating that if a State Government has not appointed a commencement date by notification, the provision takes effect after **eight years** from commencement of the **Pharmacy (Amendment) Act, 1976** (as substituted by **Act 22 of 1982**). Because the 1976 Amendment commenced on **1 September 1976**, the calculated eight-year backstop date is **1 September 1984**.
- **Uttar Pradesh Commencement Evidence Status:** **Do NOT claim that Section 42 is inapplicable in Uttar Pradesh merely because the historical UP notification has not been retrieved.** The **exact historical UP Official Gazette notification number and date** appointing commencement of Chapter V / Section 42 in Uttar Pradesh has **not** been retrieved from a primary gazette PDF in this research pass and is retained strictly as a **historical verification item for legal counsel**.
- **Critical Distinction — Dispensing Restriction vs Online Disclosure:**  
  **Section 42 concerns dispensing by unregistered persons — it is NOT a general direct-supervision rule and does NOT itself mandate public online publication of pharmacist credentials, registration numbers, or photographs.** Any online disclosure expectation derives solely from the *reported* UP FSDA circular (`FSDA/OC/2026-27/3208`), pending primary verification.

### 2.3 Digital Personal Data Protection Act, 2023 & DPDP Rules, 2025

The commencement of the **DPDP Act, 2023** (`G.S.R. 843(E)`) and the commencement of the **DPDP Rules, 2025** (`G.S.R. 846(E)`) are **two separate Gazette notifications** published on **13 November 2025** by MeitY (with exact dates below calculated from the Gazette's one-year and eighteen-month commencement clauses):

#### A. DPDP Act, 2023 Commencement — **`G.S.R. 843(E)`** *(13 November 2025, F. No. AA-11038/1/2025-CL&ES)*
| Commencement Clause | Effective Date | Exact Act Provisions Commencing |
| :--- | :--- | :--- |
| **(a) Date of publication in Official Gazette** | **13 November 2025** *(in force)* | Section **1(2)**, Section **2**, Sections **18 to 26**, **35**, **38, 39, 40, 41, 42, 43**, and Section **44(1) & (3)** *(includes DPBI establishment & procedural provisions)* |
| **(b) One year from publication** | **13 November 2026** *(in force)* | Section **6(9)** and Section **27(1)(d)** *(Consent Manager registration & related Board power)* |
| **(c) Eighteen months from publication** | **13 May 2027** *(calculated from 13 Nov 2025)* | Sections **3 to 5**, Section **6(1) to (8) & (10)**, Sections **7 to 10**, Sections **11 to 17**, Section **27** *(except clause (1)(d))*, Sections **28 to 34**, **36**, **37**, and Section **44(2)** |

#### B. DPDP Rules, 2025 Commencement — **`G.S.R. 846(E)`** *(13 November 2025, Rule 1)*
| Commencement Sub-Rule | Effective Date | Exact Rules Commencing |
| :--- | :--- | :--- |
| **Rule 1(2) — Date of publication** | **13 November 2025** *(in force)* | **Rules 1, 2, and 17 to 21** |
| **Rule 1(3) — One year from publication** | **13 November 2026** *(in force)* | **Rule 4** *(Consent Managers — note: this date governs Rule 4 and the specific Act clauses in `G.S.R. 843(E)(b)`, **not** every possible Consent Manager obligation arising under other provisions)* |
| **Rule 1(4) — Eighteen months from publication** | **13 May 2027** *(calculated from 13 Nov 2025)* | **Rules 3, 5 to 16, 22, and 23** *(includes notice under Rule 3, security safeguards under Rule 6, breach notification under Rule 7, and Data Principal rights rules)* |

#### C. Technical Corrigendum — **`G.S.R. 892(E)`** *(Dated 10 December 2025; Published in Official Gazette **11 December 2025**)*
- **Official Gazette PDF:** https://egazette.gov.in/WriteReadData/2025/268455.pdf
- **Scope & Effect on `Rule 1(3)` and `Rule 1(4)`:** `G.S.R. 892(E)` is a **technical corrigendum** to `G.S.R. 846(E)` (DPDP Rules, 2025) rectifying minor typographical, phrasing, and cross-reference errors in the English text — including standardizing Gazette phrasing (e.g., replacing *"of this Gazette"* with *"in the Official Gazette"* in commencement references such as Rule 1(3) and Rule 1(4)), singular/plural words (*"Department"* → *"Departments"*), statutory citations (*"(18 or 2013)"* → *"(18 of 2013)"*), and schedule markers (*"(a) to (f)"* → *"(a) to (g)"*).
- **Do Commencement Dates Change?:** **No.** `G.S.R. 892(E)` does **not** alter the underlying commencement dates; **13 November 2025** (immediate), **13 November 2026** (Rule 4 — 1 year), and **13 May 2027** (Rules 3, 5–16, 22, 23 — 18 months) remain anchored to the original publication date of `G.S.R. 846(E)` (**13 November 2025**).
- **Primary PDF Check Note:** Direct binary inspection of `268455.pdf` should be completed by legal counsel alongside `G.S.R. 843(E)` and `G.S.R. 846(E)` prior to launch.

> **Planning Note:** Verify the exact Official Gazette eGazette PDFs for `G.S.R. 843(E)`, `G.S.R. 846(E)`, and `G.S.R. 892(E)` with legal counsel to confirm exact wording and applicability to PharmaSite's role (Data Fiduciary vs processor) before finalizing launch readiness ahead of **13 May 2027**.

### 2.4 Drugs (Prices Control) Order, 2013 (DPCO, 2013)
- Issued under Section 3 of the Essential Commodities Act, 1955; administered by the **National Pharmaceutical Pricing Authority (NPPA)**.
- Fixes ceiling/retail prices for scheduled formulations. Reported UP FSDA PTR/PTC transparency disclosures do **not** replace DPCO/NPPA caps.

### 2.5 Consumer Protection Act, 2019 & Platform Liability Nuance
- Prohibits unfair trade practices and misleading representations; enforced by the Central Consumer Protection Authority (CCPA).
- **Platform Liability Clarification:** Operating as a **non-transactional** (information/discovery) platform **reduces** direct e-commerce checkout exposure, **but does NOT automatically eliminate**:
  - Consumer-law exposure for misleading or inaccurate representations.
  - Potential intermediary/platform obligations under applicable IT rules.
  - Grievance-handling, takedown, and defamation/privacy claim exposure.
- Enforceable Terms & Conditions, clear self-reported-data disclaimers, and a structured complaint/grievance workflow require **qualified legal counsel review**.

### 2.6 Drugs and Magic Remedies (Objectionable Advertisements) Act, 1954 & Draft E-Pharmacy Rules
- Prohibits misleading advertisements claiming cures for scheduled diseases/disorders; medicine entries on PharmaSite must remain neutral informational fields only.
- Proposed **Draft E-Pharmacy Rules (`G.S.R. 817(E)`)** have **not** been finalized into enacted law as verified in this phase.

---

## 3. DPDP Considerations for Pharmacist Photographs & Credentials

- **No Blanket Consent-Only Assumption:** Explicit consent is **not** automatically assumed to be the sole lawful basis in every scenario. Depending on legal counsel's interpretation of the final primary UP FSDA directive and the DPDP Act, lawful processing grounds may involve:
  - **Valid Consent** (accompanied by a clear privacy notice under Section 5 / Rule 3), **and/or**
  - **Applicable Statutory / Legitimate-Use Bases** under the DPDP Act *(must be evaluated by legal counsel — do not assume applicability without confirming primary law)*.
- **Employment / Appointment ≠ Automatic Authorization:** Being employed by or appointed as a registered pharmacist at a pharmacy does **not** automatically authorize public internet publication of that individual's photograph or personal details.
- **Required Platform Safeguards:** Clear privacy notice, documented attestation/consent or lawful-basis record, **data minimization** (never publish Aadhaar, PAN, personal mobile, home address, or DOB), prompt removal/replacement flow when a pharmacist departs, and legal counsel review ahead of **13 May 2027**.

---

## 4. Public-Field Legal & Abuse Risk Matrix

| Public Field | Legal / Abuse Risk | Recommended Safeguard |
| :--- | :--- | :--- |
| **Pharmacist Name & UPPC Number** | "Ghost pharmacist" reuse across stores; DPDP exposure | Duplicate active UPPC conflict flag; replacement history; no personal phone/DOB/Aadhaar |
| **Pharmacist Photograph** | Unauthorized publication / DPDP objection | Notice + documented lawful basis / attestation; prompt archival on departure |
| **Drug Licence Number & Holder Name** | Licence cloning/forgery; expired/deemed-cancelled licence misleading public | Manual verification against official records; hide private scan PDFs; show verification & retention status |
| **Premises Address** | Mismatch after relocation | Trigger `re_verification_required` on address edit |
| **Medicine Info & Stock** | Misleading availability claims; prohibited cure claims | Neutral fields only; exact `last_updated_at` IST timestamp; stale-stock warning (>7 days) as **platform safeguard** |

---

## 5. Source Traceability Table

*Secondary journalism and vendor commentary are **never** official government notifications. No URLs are invented; uninspected primary PDFs are explicitly marked.*

### A. Government-Hosted Copies of Gazette Documents
| Source Title | Direct URL | Date / Reference | Claims Supported / Inspection Status |
| :--- | :--- | :--- | :--- |
| **DPDP Rules, 2025 — Technical Corrigendum `G.S.R. 892(E)`** | https://egazette.gov.in/WriteReadData/2025/268455.pdf | Dated **10 Dec 2025**; Published **11 Dec 2025** | Corrects wording in `G.S.R. 846(E)` incl. `Rule 1(3)` & `Rule 1(4)` phrasing; commencement dates unchanged — *raw binary PDF to be inspected by legal counsel* |

### B. Primary Government Sources & Official Portals
| Source Title | URL | Date / Reference | Claims Supported / Limitations |
| :--- | :--- | :--- | :--- |
| **Electronic Gazette of India (eGazette)** | https://egazette.gov.in | Nov–Dec 2025 Extraordinary | Official repository for `G.S.R. 843(E)`, `G.S.R. 846(E)`, `G.S.R. 892(E)`, and Drugs Rules amendments |
| **MeitY — DPDP Act & Rules Portal** | https://www.meity.gov.in | `G.S.R. 843(E)` & `G.S.R. 846(E)`, **13 Nov 2025** | Official Ministry portal for DPDP framework |
| **NPPA — DPCO 2013 Page** | https://nppa.gov.in/en/drugs-prices-control-order-2013/ | DPCO 2013 & amendments | Official direct page for NPPA price-control framework |
| **India Code (Central Acts)** | https://www.indiacode.nic.in | *PDF cited online consolidated only up to **31 Dec 2016*** | Historical statutory text only — **does not reflect post-2016 amendments** |
| **CDSCO Official Portal** | https://cdsco.gov.in | Current | Drugs & Cosmetics Act/Rules regulatory portal |
| **Pharmacy Council of India (PCI)** | https://www.pci.nic.in | Pharmacy Act, 1948 | Central statutory body for Pharmacy Act |
| **UP FSDA Official Portal** | https://fsdaup.gov.in | Official portal | Checked — **signed PDF of `FSDA/OC/2026-27/3208` NOT retrieved here** |
| **UP Pharmacy Council (UPPC)** | https://uppc.up.gov.in / https://apps.uppc.in/online/ | Official portal | Pharmacist registration & online verification portal |
| **Department of Consumer Affairs** | https://doca.gov.in | Consumer Protection Act, 2019 | Consumer protection & CCPA portal |
| **Press Information Bureau (PIB)** | https://www.pib.gov.in | Official releases | Government press releases (e.g., DPDP notifications) |

### C. Secondary Legal Text Mirrors *(Cross-Check Against Official eGazette PDFs)*
| Source Title | URL / Reference | Date | Claims Supported |
| :--- | :--- | :--- | :--- |
| `dpdpa.in` — `G.S.R. 843(E)` text mirror | https://dpdpa.in | 13 Nov 2025 | Section-by-section commencement clauses (a), (b), (c) of DPDP Act, 2023 |
| `dpdpa.com` — `G.S.R. 846(E)` Rule 1 mirror | https://dpdpa.com | 13 Nov 2025 | Rule 1(2)–(4) commencement breakdown for DPDP Rules, 2025 |
| `medyzen.in` / `getduesafe.com` — Rule 63 mirrors | Trade legal mirrors | `G.S.R. 1337(E)`, 27 Oct 2017 | Conditional validity, 5-year retention fee, 2%/mo late fee (max 6 months), deemed cancellation — verify against official eGazette |

### D. Secondary Journalism *(NOT Official Notifications)*
| Source Name | URL | Date / Reference | Claims Supported / Limitations |
| :--- | :--- | :--- | :--- |
| **Trade Press — *Pharmabiz*** | https://www.pharmabiz.com | Oct 2026 | Reports circular `FSDA/OC/2026-27/3208`, Dr. Roshan Jacob, 1 Nov 2026 effective date, hospital pricing transparency, UPCDA reaction *(direct article URL not captured in search redirect)* |
| **News Summary — *GKToday*** | https://www.gktoday.in | Oct 2026 | Summarizes reported website, QR code, and hospital PTR/PTC directive *(direct article URL not captured in search redirect)* |

### E. Vendor / Industry Commentary *(NOT Official Notifications)*
| Sources | Date / Reference | Claims Supported / Limitations |
| :--- | :--- | :--- |
| Pharmacy software / compliance vendor portals (`vyaparapp.in`, `papasystem.in`, `sidhahisab.com`, `openinkhub.io`, `orpinsai.com`, `mocdoc.com`, `vrspharmacy.in`, `martinconnect.in`) | Oct–Nov 2026 | Corroborate reported `3208` reference and mention both **1 Oct 2026** and **6 Oct 2026** dates — **not authoritative legal sources** |

---

## 6. Legal / Regulatory Questions Still Requiring Counsel Review

1. Obtain and inspect the **signed primary PDF(s)** of UP FSDA circular **`FSDA/OC/2026-27/3208`** (6 Oct 2026) and any related **1 Oct 2026** directive/order.
2. Obtain the **official UP Gazette notification** establishing commencement of Chapter V / Section 42 of the Pharmacy Act, 1948 in Uttar Pradesh.
3. Verify the **current official eGazette text of Rule 63** (and any post-2017 Drugs Rules amendments through December 2026).
4. Verify the **official eGazette PDFs** of `G.S.R. 843(E)` and `G.S.R. 846(E)` and determine PharmaSite's exact DPDP role and lawful basis for pharmacist photo publication.
5. Confirm whether a **shared platform URL** (`/pharmacies/[slug]`) satisfies "website" under the circular, and confirm exact `PTR`/`PTC` definitions and stock granularity (counts vs bands).
6. Draft and approve Terms & Conditions, Privacy Policy, disclaimers, and grievance-redressal obligations addressing consumer-law, intermediary, and misleading-representation risks.
