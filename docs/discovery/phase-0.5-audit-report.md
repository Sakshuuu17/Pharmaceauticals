# Phase 0.5 — Independent Discovery Audit Report

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 23, 2026  
**Audit Verdict:** **CONDITIONAL PASS**

---

## 1. Audit Scope

Independent, critical review of all 10 original Phase 0 discovery documents under `docs/discovery/`, covering:
- Internal accuracy, consistency, completeness, and cross-document references.
- Independent re-verification of reported UP FSDA circular **`FSDA/OC/2026-27/3208`** and Indian statutory frameworks.
- Gap assessment across 16 business lifecycle areas (onboarding, ownership changes, multi-pharmacist support, expiry/renewal, catalogue ownership, stock history, stale warnings, unpublication, suspension/reinstatement, duplicates, fraud, complaints, closure, DPDP export/deletion, audit tracking).
- Security & tenant-isolation threat review.
- Cloud architecture, official pricing, and commercial terms re-verification.
- Local Git repository state and safe future connection procedure (read-only; no Git commands modifying state).

---

## 2. Documents Reviewed

1. `client-profile.md`
2. `business-analysis.md`
3. `stakeholder-analysis.md`
4. `regulatory-research.md`
5. `functional-requirements.md`
6. `non-functional-requirements.md`
7. `business-workflows.md`
8. `risk-register.md`
9. `assumptions-and-open-questions.md`
10. `phase-0-summary.md`

---

## 3. Summary of Findings by Severity

### Critical Issues
| ID | Issue Found | Resolution / Action |
| :--- | :--- | :--- |
| **AUD-C1** | **Unverified Primary Source for `FSDA/OC/2026-27/3208`:** Even targeted searches on `site:up.gov.in` and `fsdaup.gov.in` did **not** yield a downloadable signed primary PDF. Issue date remains inconsistent across secondary sources (`1 Oct 2026` vs `6 Oct 2026`). | Reaffirmed strictly as *secondary-corroborated / primary-PDF-unverified*. Added *Pharmabiz* + **UPCDA** trade context. Legal counsel must inspect signed circular before locking compliance claims or final schema. |
| **AUD-C2** | **DPDP Rules 2025 Exact Effective Timeline Missing:** Phase 0 vaguely referenced "phased timelines" without noting that core Data Fiduciary / Data Principal obligations take full effect **13 May 2027** (~5 months away from Dec 2026). | Updated `regulatory-research.md` and `risk-register.md` (`RSK-14`) with exact G.S.R. 843(E) & 846(E) dates: **13 Nov 2025** (DPBI), **13 Nov 2026** (Consent Managers — already in force), **13 May 2027** (core obligations). |
| **AUD-C3** | **Missing Commercial Production Hosting Approval:** Verified Vercel Hobby bans commercial use & Supabase Free auto-pauses with zero backups. | Preserved as mandatory launch blocker (`RSK-08`, `RSK-11`); sharpened official pricing details in `business-analysis.md`. |

### High-Priority Issues
| ID | Issue Found | Resolution / Action |
| :--- | :--- | :--- |
| **AUD-H1** | **Single-Pharmacist Assumption:** Real extended-hour/hospital pharmacies often employ 2+ registered pharmacists, yet `FR-PH-04` assumed only one. | Updated `FR-PH-04` to support multi-pharmacist records (`effective_from`/`effective_to`) and added `OQ-20`. |
| **AUD-H2** | **Missing Stock Publication History:** Resetting `last_updated_at` alone loses evidence proving periodic/weekly updates were performed. | Added `FR-PH-13` (read-only snapshot history). |
| **AUD-H3** | **Missing Ownership Transfer, Closure, Complaint Ticket & DPDP Request Workflows:** Gaps across business lifecycle items B, I, M, N, and O. | Added Workflows **14–17** in `business-workflows.md`, plus `FR-PUB-20`, `FR-PH-14`, `FR-PH-15`, `FR-AD-12`, `FR-AD-13`, `FR-AD-14`. |
| **AUD-H4** | **Duplicate / "Ghost" Pharmacist Reuse Risk:** No automated conflict check when one UPPC number appears under multiple pharmacies. | Added `FR-AD-12` and `RSK-16`. |

### Medium & Low-Priority Issues
| ID | Issue Found | Resolution / Action |
| :--- | :--- | :--- |
| **AUD-M1** | **Broken Cross-Document Reference (`OQ-11` vs `OQ-05`):** Both `client-profile.md` and `functional-requirements.md` (`FR-PUB-18`) incorrectly referenced `OQ-11` for hospital pharmacies; the actual question is `OQ-05`. | Corrected both references to `OQ-05`. |
| **AUD-M2** | **Supabase & Vercel Pricing Precision:** Phase 0 combined Supabase standard/cached egress and omitted Vercel Pro's 1 TB Flat Rate CDN baseline, free read-only viewer seats, and Fair Use Guidelines. | Updated `business-analysis.md` Sections 5.1–5.2 with exact verified figures separated from estimates. |
| **AUD-M3** | **Undefined Medicine Catalogue Ownership & Data Retention Period:** Unclear whether pharmacies share a curated catalog or own isolated rows, and no retention window defined for closed/departed records. | Added `OQ-21` and `OQ-22`. |
| **AUD-L1** | **No Publication-Risk Matrix for Public Fields:** Legal/abuse risk of each public field (name, UPPC, photo, licence, address, stock) wasn't consolidated in one table. | Added Section `1.4` to `regulatory-research.md`. |

---

## 4. Independent Regulatory Evidence Assessment

| Instrument | Status | Evidence Summary |
| :--- | :---: | :--- |
| **UP FSDA Circular `FSDA/OC/2026-27/3208`** | **Unverified Primary / Corroborated Secondary** | Widely reported by *Pharmabiz* (noting UPCDA concerns), GKToday, and compliance portals as issued Oct 2026 (Oct 1 vs Oct 6 discrepancy) under Dr. Roshan Jacob, effective 1 Nov 2026. **No signed primary PDF retrieved from `fsdaup.gov.in` or `up.gov.in`.** Do **not** treat specific sub-clauses (domain rules, duty timings, photo verbatim text, PTR/PTC exact definition, unit count vs bands) as legally confirmed until primary PDF is inspected. |
| **Drugs & Cosmetics Act, 1940 / Drugs Rules, 1945** | **Confirmed Primary Law** | Governs Form 20/21 retail licences & 5-year retention. |
| **Pharmacy Act, 1948 (Section 42)** | **Confirmed Primary Law** | Registered pharmacist dispensing restriction. |
| **DPCO, 2013 (NPPA)** | **Confirmed Primary Law** | Ceiling/retail pricing controls; separate from transparency disclosures. |
| **Consumer Protection Act, 2019** | **Confirmed Primary Law** | Prohibits misleading stock/availability/identity claims. |
| **DPDP Act, 2023 & Rules, 2025** | **Confirmed Primary Law** | G.S.R. 843(E) & 846(E) notified **13 Nov 2025**. Phase 1 (13 Nov 2025) & Phase 2 (13 Nov 2026) in force; **Phase 3 core compliance in force 13 May 2027**. |
| **Drugs & Magic Remedies Act, 1954** | **Confirmed Primary Law** | Bars misleading cure/therapeutic claims. |
| **Draft E-Pharmacy Rules (`G.S.R. 817(E)`)** | **Draft / Not Enacted** | Avoiding e-commerce/orders keeps PharmaSite out of this unsettled regime. |

---

## 5. Independent Security Assessment

Phase 0 security foundations (`RLS`, tenant isolation, private buckets, server-only service role, MFA for Super Admin, audit logs) are sound in direction. Audit highlights **5 refinements** to design explicitly in Phase 1:
1. **Storage Path Isolation:** Prefix private document paths with `pharmacy_id/` and enforce Storage RLS matching ownership/role; never use predictable public filenames for private scans.
2. **Audit Immutability vs DPDP Erasure:** Use non-PII tombstone/anonymized IDs inside audit logs if a Data Principal requests erasure, preserving audit integrity without retaining prohibited PII.
3. **Ghost Pharmacist & Duplicate Checks:** Enforce uniqueness/conflict alerts for active UPPC numbers and licence numbers server-side.
4. **No PII in URLs, Logs, or Analytics:** Never pass emails, phone numbers, licence numbers, or UPPC numbers in query strings of analytics/error trackers.
5. **Anti-Abuse on Public Forms:** Pair rate limiting with bot protection (e.g., Turnstile/CAPTCHA) on registration, contact, and complaint forms.

---

## 6. Architecture & Infrastructure Assessment

- **Stack Verdict:** **Confirmed appropriate** — Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Supabase, Vercel Pro, GitHub.
- **Verified Official Terms (Dec 2026):**
  - **Vercel Hobby (\$0):** Strictly non-commercial; pauses on hitting hard caps (100 GB Fast Data Transfer).
  - **Vercel Pro (\$20/deploying seat/mo):** Commercial permitted; includes \$20 non-rolling usage credit, free read-only viewer seats, Flat Rate CDN (1 TB baseline), Spend Management alerts.
  - **Supabase Free (\$0):** 500 MB DB limit (2 GB fixed disk), 1 GB storage (50 MB max upload), 5 GB standard + 5 GB cached egress, 50k MAU, auto-pauses after 7 days, **no backups**.
  - **Supabase Pro (from \$25/mo org):** Includes \$10 compute credit (covers Micro instance), 8 GB disk, 100 GB storage, 250 GB standard + 250 GB cached egress, 100k MAU, daily backups (7-day retention), never pauses.
- *Clearly labelled as estimates:* Total monthly launch cost (~\$50–60/mo) and storage/scaling projections depend on actual pharmacy count and document sizes.

---

## 7. Local Git Status & Safe Future Connection Procedure

- **Current state:** `/Users/sakshamsrivastava/Downloads/Pharmaceauticals` has **no `.git` directory** and no configured remote. (No Git commands altering state were run during this audit.)
- **Recommended Safe Procedure (for a future approved phase — DO NOT run yet):**
  1. Clone `https://github.com/Sakshuuu17/Pharmaceauticals.git` into a **separate temporary folder** first to inspect whether any remote commits, branches, README, or license files already exist.
  2. Create a feature/discovery branch (e.g., `docs/phase-0-discovery`) if branch protection applies.
  3. Copy `docs/discovery/` into the cloned repository without overwriting any existing remote files.
  4. Review `git status` and `git diff`, commit with a clear message, and push **only after explicit VinayakAI approval**.

---

## 8. Corrections Made (Audit Trail)

| File | Change Summary |
| :--- | :--- |
| `client-profile.md` | Fixed broken cross-reference `OQ-11` → `OQ-05` for hospital pharmacies. |
| `business-analysis.md` | Sharpened verified Supabase Free/Pro (standard vs cached egress, 50 MB upload cap, 2 GB disk) and Vercel Pro (1 TB baseline, free viewer seats, Fair Use Guidelines) details; labelled storage sizing as estimate. |
| `regulatory-research.md` | Added exact DPDP Rules 2025 phased enforcement dates (**13 Nov 2025 / 13 Nov 2026 / 13 May 2027**), *Pharmabiz*/UPCDA reference, and Section 1.4 Public-Field Legal/Abuse Risk Matrix. |
| `functional-requirements.md` | Fixed `FR-PUB-18` reference (`OQ-11` → `OQ-05`); upgraded `FR-PH-04` to multi-pharmacist ready; added `FR-PUB-20`, `FR-PH-13`–`FR-PH-15`, `FR-AD-12`–`FR-AD-14`. |
| `business-workflows.md` | Added Workflows **14** (Ownership Transfer), **15** (Voluntary Unpublication & Closure), **16** (Complaint Tickets), **17** (DPDP Data Export/Deletion); expanded Workflow 13 monitoring. |
| `risk-register.md` | Updated `RSK-14` with **13 May 2027** DPDP deadline; added `RSK-16` (Ghost Pharmacist reuse). |
| `assumptions-and-open-questions.md` | Added `OQ-20` (multi-pharmacist), `OQ-21` (catalogue ownership), `OQ-22` (retention periods). |
| `phase-0-summary.md` | Updated status to reflect Phase 0.5 audit and linked `phase-0.5-audit-report.md`. |
| `phase-0.5-audit-report.md` | Created this independent audit report. |

---

## 9. Remaining Open Questions & Blocking Items

Before **Phase 1 architecture lock / production launch**, resolve:
- **Blocking Architecture:** `OQ-01`–`OQ-07`, `OQ-20` (multi-pharmacist), `OQ-21` (catalogue ownership), plus obtaining the signed primary PDF of **`FSDA/OC/2026-27/3208`**.
- **Blocking Implementation / Launch:** `OQ-08`–`OQ-13`, `OQ-22` (retention periods), paid **Supabase Pro + Vercel Pro** budget approval, legal counsel sign-off on Terms/Privacy/DPDP (ahead of **13 May 2027**), and maintenance SLA.

---

## 10. Final Verdict

**Verdict: `CONDITIONAL PASS`**

The discovery documentation is now substantially stronger, internally consistent, independently fact-checked, and transparent about legal and evidentiary boundaries. It is **ready to advance to Phase 1 planning once VinayakAI approves** and resolves the listed blocking client/legal items (specifically `OQ-01`–`OQ-07`, `OQ-20`, `OQ-21`, and primary verification of `FSDA/OC/2026-27/3208`).

> **MANDATORY STOP:** Phase 0.5 audit is complete. No Phase 1 work, code, dependencies, migrations, `.env` files, Git commands, or Supabase changes have been made. Awaiting explicit approval from **VinayakAI**.
