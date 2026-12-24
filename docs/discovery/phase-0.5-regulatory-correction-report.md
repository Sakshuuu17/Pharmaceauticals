# Phase 0.5 — Regulatory Document Correction Report

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Document Status:** Updated after Final Regulatory Verification Pass (v2.1)  
**Date:** December 23, 2026  
**Scope:** Documentation-only regulatory correction & verification pass on `docs/discovery/regulatory-research.md`

---

## 1. Files Changed

| File | Action | Reason |
| :--- | :--- | :--- |
| [regulatory-research.md](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/discovery/regulatory-research.md) | **Updated (v2.1)** | Applied regulatory corrections + verified final pass for Requirements A–D (Pharmacy Act 1976/1982 backstop, `G.S.R. 892(E)` corrigendum, qualified Rule 63 validity, source traceability) |
| [phase-0.5-regulatory-correction-report.md](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/discovery/phase-0.5-regulatory-correction-report.md) | **Updated (v2.1)** | Records actual verified corrections from both passes, unverified claims, legal blockers, and final recommendation |

No unrelated documents, application code, dependencies, SQL migrations, `.env` files, Git metadata, or Supabase resources were modified.

---

## 2. Corrections Made

1. **DPDP Act vs DPDP Rules Commencement Separated (`Sec. 2.3`):**
   - Separated **`G.S.R. 843(E)`** (DPDP Act, 2023 commencement, 13 Nov 2025) from **`G.S.R. 846(E)`** (DPDP Rules, 2025 commencement, 13 Nov 2025).
   - Listed the exact Act sections commencing on **13 Nov 2025**, **13 Nov 2026** (Section 6(9) & Section 27(1)(d)), and **13 May 2027** (calculated from 18 months).
   - Listed the exact Rules commencing under **Rule 1(2)** (Rules 1, 2, 17–21), **Rule 1(3)** (**Rule 4** — clarifying this does *not* automatically cover every possible Consent Manager obligation), and **Rule 1(4)** (Rules 3, 5–16, 22, 23).
   - Removed the vague phrase *"full core compliance"*.
2. **Drugs Rules, 1945 — Rule 63 & Consolidation Limit (`Sec. 2.1`):**
   - Distinguished **perpetual licence duration** from the **five-year retention-fee obligation**, 2%/month late fee (max 6 months), and deemed cancellation under **`G.S.R. 1337(E)`** (27 Oct 2017, Rule 63).
   - Added an explicit warning that the commonly cited **India Code PDF is consolidated only up to 31 December 2016** and is **not** a complete statement of the law as of December 2026.
   - Marked post-2017 amendment completeness as requiring official eGazette/CDSCO verification.
3. **Pharmacy Act, 1948 — Section 1(3) & Section 42 Separation (`Sec. 2.2`):**
   - Explained the **Section 1(3)** state-notification commencement qualification for Chapters III, IV, and V.
   - Explicitly recorded that the **historical UP Official Gazette notification** commencing Chapter V / Section 42 in Uttar Pradesh was **not** retrieved and requires primary verification.
   - Separated statutory physical supervision (Section 42) from online publication of pharmacist credentials/photos (attributed solely to the *reported* UP FSDA directive).
4. **UP FSDA Circular Oct 1 vs Oct 6 Treated Separately (`Sec. 1.1`):**
   - Stopped claiming the **1 Oct 2026** and **6 Oct 2026** dates are contradictory; recorded them separately as potentially related instruments pending primary signed PDFs.
   - Preserved status: **Signed primary circular NOT obtained**; all specific sub-clauses remain **secondary-reported / unverified**.
5. **DPDP & Pharmacist Photographs (`Sec. 3`):**
   - Removed the blanket assumption that explicit consent is *always* the only lawful basis.
   - Explained notice, consent, other potentially applicable statutory/legitimate-use bases (subject to legal counsel review), data minimization, and that **employment/appointment does not automatically authorize public photo publication**.
6. **Platform Liability Nuance (`Sec. 2.5`):**
   - Clarified that non-transactional design reduces e-commerce checkout risk **but does NOT automatically eliminate** consumer-law, intermediary, misleading-representation, or grievance-handling exposure.
7. **Stock Disclosure Classification (`Sec. 1.2`):**
   - Kept weekly stock updates as **secondary-reported / unverified**; exact quantities vs availability bands remain **unverified**; reclassified stale-data warning (>7 days) as a **recommended platform safeguard**, not a confirmed statutory clause.
8. **Source Traceability (`Sec. 5`):**
   - Reorganized sources into three distinct tiers: **A. Primary/Official Government Sources**, **B. Secondary Legal Text Mirrors**, and **C. Secondary Journalism & Industry/Vendor Commentary**, specifying dates, URLs, and exact claims supported.

---

## 2B. Final Verification Pass — Additional Corrections Applied (v2.1)

| Requirement | Finding in v2.0 | Actual Change Applied in v2.1 |
| :--- | :--- | :--- |
| **A. Pharmacy Act (`Sec. 2.2`)** | Missing exact **1 September 1976** commencement date, **Act 22 of 1982** eight-year substitution, and **1 September 1984** calculated backstop; also used imprecise phrase *"physical supervision/dispensing"*. | Added exact **1 September 1976** commencement of the Pharmacy (Amendment) Act, 1976, **Act 22 of 1982** eight-year backstop (**1 September 1984**), clarified Section 42 concerns **dispensing by unregistered persons** (not a general direct-supervision rule), and kept online publication separated as a reported UP FSDA claim. |
| **B. DPDP Corrigendum `G.S.R. 892(E)` (`Sec. 2.3(C)` & `Sec. 5(A)`)** | **Missing entirely** in v2.0. | Added **`G.S.R. 892(E)`** (dated **10 Dec 2025**, published **11 Dec 2025**) with direct Official Gazette PDF URL `https://egazette.gov.in/WriteReadData/2025/268455.pdf`, explained its technical corrections affecting Gazette phrasing (including `Rule 1(3)` and `Rule 1(4)`), and clarified that **commencement dates do NOT change**. |
| **C. Rule 63 (`Sec. 2.1`)** | Core facts present (5-year retention fee, 2%/mo late fee max 6 months, deemed cancellation, post-2017 verification flag). | Tightened wording to explicit **qualified perpetual validity** (*"valid perpetually, unless suspended or cancelled by the licensing authority, and subject to timely payment of the retention fee"*). |
| **D. Source Traceability (`Sec. 5`)** | Missing direct `G.S.R. 892(E)` eGazette PDF link. | Added direct URL `https://egazette.gov.in/WriteReadData/2025/268455.pdf` with exact date, reference number, supported claims, and binary-PDF counsel-inspection note. |

---

## 3. Sources Verified (Secondary Mirrors & Official Portals)
- Official government portals verified as live reference points: `meity.gov.in`, `egazette.gov.in`, `cdsco.gov.in`, `indiacode.nic.in` *(consolidated up to 31 Dec 2016)*, `nppa.gov.in`, `pci.nic.in`, `fsdaup.gov.in`, `uppc.up.gov.in`, `apps.uppc.in/online/`, `doca.gov.in`, `pib.gov.in`.
- Exact text of `G.S.R. 843(E)` clauses (a)–(c), `G.S.R. 846(E)` Rule 1(2)–(4), and Rule 63 (`G.S.R. 1337(E)`) corroborated via public legal text mirrors (`dpdpa.in`, `dpdpa.com`, `medyzen.in`, `getduesafe.com`) — **recommended for direct confirmation against official eGazette PDFs by legal counsel**.
- Secondary reporting on `FSDA/OC/2026-27/3208` traced to *Pharmabiz*, *GKToday*, and multiple industry portals (explicitly **not** treated as official notifications).

---

## 4. Claims Still Unverified
1. Signed primary PDF(s) of **UP FSDA Circular `FSDA/OC/2026-27/3208`** (6 Oct 2026) and any related **1 Oct 2026** directive/order.
2. Exact UP FSDA statutory wording on: shared domain vs standalone domain, exact stock quantities vs availability bands, pharmacist photo verbatim requirement, duty timings, and `PTR`/`PTC` definitions.
3. Exact historical **UP Official Gazette notification number/date** commencing Chapter V / Section 42 of the Pharmacy Act, 1948 in Uttar Pradesh.
4. Any amendments to **Rule 63 / Drugs Rules, 1945** enacted *after* `G.S.R. 1337(E)` (27 Oct 2017) through December 2026.
5. Final enacted status of Draft E-Pharmacy Rules (`G.S.R. 817(E)`) — no enactment verified.

---

## 5. Remaining Legal Blockers
- Obtain & legally review signed UP FSDA primary circular PDF(s).
- Counsel sign-off on official eGazette PDFs for `G.S.R. 843(E)`, `G.S.R. 846(E)`, and current Rule 63 text.
- Legal determination of PharmaSite's DPDP role, lawful basis for pharmacist photos, and consumer/intermediary disclaimers + Terms & Privacy Policy ahead of **13 May 2027**.

---

## 6. Final Recommendation

**Status: `CONDITIONAL PASS`** — `docs/discovery/regulatory-research.md` is now legally disciplined, transparent about evidentiary limits, and accurately distinguishes primary law, mirrors, and secondary reporting. Proceed to Phase 1 planning **only after explicit approval from VinayakAI** and subject to the listed legal verification items remaining open until counsel signs off.

> **STOP:** No Phase 1 work, code, dependencies, migrations, `.env` edits, Git operations, or Supabase changes have been performed. Awaiting explicit approval.
