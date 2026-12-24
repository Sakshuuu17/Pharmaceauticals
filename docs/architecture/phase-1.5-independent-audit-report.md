# Phase 1.5 — Independent Architecture Audit Report

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 23, 2026  
**Audit Type:** Independent Read-Only Architecture Audit *(Zero existing files modified; no automatic corrections applied)*  
**Overall Executive Verdict:** **`CONDITIONAL PASS`**

---

## 1. Executive Verdict

| Audit Area | Grade | Summary |
| :--- | :---: | :--- |
| **A. Overall Architecture** | **PASS** | Clean modular monolith (Next.js App Router + Supabase + Vercel); clear public vs authenticated boundaries; appropriate MVP non-transactional scope. |
| **B. Database Design** | **CONDITIONAL PASS** | Solid 19-table conceptual baseline, **but 4 real integrity/constraint gaps** found (`AUD-DB-01` to `AUD-DB-04`, incl. shared `pharmacists` cross-tenant risk and missing partial unique index on snapshots). |
| **C. Tenant Isolation** | **CONDITIONAL PASS** | Strong default-deny RLS strategy, **but** shared `pharmacists` master table and missing composite FKs could enable cross-tenant reference bugs if implemented naively. |
| **D. Auth & Authorization** | **CONDITIONAL PASS** | Good cookie/MFA/role-table design; minor terminology & `support_reviewer` permission ambiguity (`AUD-DB-05`, `AUD-SEC-04`). |
| **E. API Design** | **CONDITIONAL PASS** | Good security envelope & rate-limit intent, **but** missing several core `GET`/`DELETE` endpoints and needs explicit persistent rate-limit backing store (`AUD-DB-07`, `AUD-SEC-02`). |
| **F. Storage Security** | **CONDITIONAL PASS** | Good public/private bucket split, **but** direct member upload into `public_media` risks exposing **unapproved** pharmacist photos before verification (`AUD-SEC-01`). |
| **G. Auditability** | **PASS** | Append-only design, no admin impersonation, tombstone erasure strategy; minor additions recommended for export logging (`AUD-SEC-03`). |
| **H. Privacy & Regulatory** | **PASS** | Accurately aligns with `regulatory-research.md` **v2.2** (`G.S.R. 843(E)`, `846(E)`, `892(E)`, **13 May 2027**); zero unverified UP FSDA rules treated as law. |
| **I. Deployment & Ops** | **PASS** | Clean dev/staging/prod split, env var discipline, CI plan, migrations, incident severities; slight serverless rate-limit store clarification needed. |
| **Cost & Technology Audit** | **PASS** *(w/ nuance)* | Stack appropriate; **distinguish** Vercel Hobby *ToS ban* from Supabase Free *technical/operational risk* (`AUD-OPS-01`). |
| **Open-Question Dependencies** | **PASS** | All `OQ-01`–`OQ-13` and `OQ-20`–`OQ-22` explicitly mapped without inventing client answers. |
| **Implementation Readiness** | **CONDITIONAL PASS** | Close the 4 DB/Storage/Rate-limit specs + lock client OQs before starting Phase 2B SQL migrations. |

---

## 2. Documents Inspected (Read-Only Verified)

- **`docs/discovery/` (14/14 untouched):** `assumptions-and-open-questions.md`, `business-analysis.md`, `business-workflows.md`, `client-profile.md`, `functional-requirements.md`, `non-functional-requirements.md`, `phase-0-final-closure-report.md`, `phase-0-summary.md`, `phase-0.5-audit-report.md`, `phase-0.5-final-review-report.md`, `phase-0.5-regulatory-correction-report.md`, `regulatory-research.md` (**v2.2**), `risk-register.md`, `stakeholder-analysis.md`.
- **`docs/architecture/` (12/12 untouched):** `api-design.md`, `architecture-decisions.md`, `architecture-overview.md`, `architecture-risk-register.md`, `database-design.md`, `deployment-and-operations.md`, `phase-1-summary.md`, `role-permission-matrix.md`, `security-architecture.md`, `storage-and-data-lifecycle.md`, `technology-stack-evaluation.md`, `workflow-architecture.md`.

---

## 3. Detailed Findings Register

### Critical Issues
*(0 fundamental architecture blockers requiring redesign; 0 secret leaks or fake compliance claims found.)*

### High-Priority Issues

| Finding ID | Severity | Affected Document & Section | Explanation | Recommended Correction *(Do Not Auto-Apply)* | Blocks Impl. / Launch? |
| :--- | :---: | :--- | :--- | :--- | :---: |
| **AUD-DB-04** | **High** | `database-design.md` — *Sec. 2.2 (`pharmacists`)* | `pharmacists` is modelled as a **shared global table** without `pharmacy_id`. If Pharmacy B submits the same UPPC number as Pharmacy A, a naive lookup/edit could **leak or overwrite Pharmacy A's pharmacist PII/photo** — a subtle cross-tenant privacy leak. | Scope pharmacist records **per pharmacy** (recommended for MVP) OR make global `pharmacists` strictly read-only/admin-curated so pharmacies never read or mutate another store's record; handle duplicate UPPC strictly via server-side conflict alerts. | **Yes (before Phase 2B SQL)** |
| **AUD-SEC-01** | **High** | `security-architecture.md` — *Sec. 3* & `storage-and-data-lifecycle.md` — *Sec. 1* | Allowing `pharmacy_owner`/`admin` to upload directly into `public_media` risks making **unapproved / unverified pharmacist photos** publicly accessible via CDN URL before Super Admin review or lawful-basis verification. | Upload all pending photos to `private_docs` (staging prefix); promote/copy server-side into `public_media` **only after** verification & approval. | **Yes (before Phase 2B/2D)** |
| **AUD-DB-02** | **High** | `database-design.md` — *Sec. 2.3 (`stock_publication_snapshots`)* | Lacks a partial unique index enforcing at most one current snapshot per pharmacy (`UNIQUE (pharmacy_id) WHERE is_current = true`). Concurrent publish clicks could leave **two** live snapshots. | Add partial unique index + lock pharmacy row (`SELECT ... FOR UPDATE`) inside the atomic publish transaction. | **Yes (before Phase 2B SQL)** |
| **AUD-DB-03** | **High** | `database-design.md` — *Sec. 2.1–2.3 (Cross-table FKs)* | Single-column FKs (`document_id`, `pharmacy_medicine_id`, `storefront_image_doc_id`) do **not** prevent a row in Pharmacy A from pointing to an object/row belonging to Pharmacy B at the DB level. | Enforce composite FKs `(pharmacy_id, id)` or validation triggers ensuring referenced rows belong to the same `pharmacy_id`. | **Yes (before Phase 2B SQL)** |
| **AUD-DB-01** | **High** | `database-design.md` — *Sec. 2.3 (`stock_snapshot_items`)* | Missing direct `pharmacy_id` column (slows RLS) and missing `UNIQUE (snapshot_id, pharmacy_medicine_id)` (permits duplicate medicine lines in one published snapshot). | Add `pharmacy_id` (composite FK) and `UNIQUE (snapshot_id, pharmacy_medicine_id)`. | **Yes (before Phase 2B SQL)** |
| **AUD-SEC-02** | **High** | `api-design.md` — *Sec. 1–2* & `deployment-and-operations.md` — *Sec. 2* | `api-design.md` assumes strict IP/hr rate limits (`5 req/hr/IP`), but `deployment-and-operations.md` lists `RATE_LIMIT_REDIS_URL` as *"optional at scale"*. **In-memory rate limiting fails on Vercel serverless** (stateless ephemeral instances). | Specify a real distributed/persistent limiter from MVP launch (e.g., Upstash Redis free/paid, Vercel WAF rate-limit rules, or DB-backed counter for low-volume forms). | **Yes (before prod launch)** |

### Medium-Priority Issues

| Finding ID | Severity | Affected Document & Section | Explanation | Recommended Correction *(Do Not Auto-Apply)* | Blocks Impl. / Launch? |
| :--- | :---: | :--- | :--- | :--- | :---: |
| **AUD-DB-05** | **Medium** | `api-design.md` — *Sec. 2 (`POST /auth/register`)* vs `database-design.md` — *Sec. 2.1* | Register endpoint mentions creating a *"pharmacy_admin user"*, while DB models `user_roles` (`super_admin`, `support_reviewer`) and `pharmacy_memberships.member_role` (`owner`, `admin`, `staff`). Ambiguous terminology. | Standardize wording: registration creates a base authenticated `user_profiles` account; onboarding grants `pharmacy_memberships.member_role = 'owner'`. | No (clarify before Phase 2C) |
| **AUD-DB-06** | **Medium** | `database-design.md` — *Sec. 2.1 (`pharmacies`)* | No `pharmacy_slug_history` table if a pharmacy ever requires an approved canonical slug change without breaking printed counter QR standees. | Add optional `pharmacy_slug_history (old_slug, pharmacy_id, changed_at)` for 301 redirects (or state slugs are immutable post-approval). | No |
| **AUD-DB-07** | **Medium** | `api-design.md` — *Sec. 3–4* | Missing endpoints: `GET /pharmacy/profile`, `GET /pharmacy/licences`, `GET /pharmacy/pharmacists`, `DELETE /pharmacy/medicines/:id` (archive), `GET /pharmacy/documents/:id/signed-url` (own doc view), `GET /admin/users`, `GET /admin/pharmacies/:id`, `GET /admin/conflicts`, `POST /admin/pharmacies/:id/reactivate` (explicitly split from suspend), and `GET /api/health` (referenced in `deployment-and-operations.md`). | Add these explicit contracts before Phase 2D–2G build. | No (before API build) |
| **AUD-SEC-03** | **Medium** | `role-permission-matrix.md` — *Sec. 2* & `api-design.md` — *Sec. 1, 4* | Missing explicit audit events for **audit-log exports** and **DPDP data exports**, and missing identity-verification step description preventing fake `POST /privacy-requests` export IDOR attacks. | Log all admin/DPDP exports; require verified identity proof before releasing any data package. | No (before Phase 2G) |
| **AUD-SEC-04** | **Medium** | `role-permission-matrix.md` — *Sec. 2 (line 44)* | `support_reviewer` permission for verifying licences/pharmacists reads *"Recommend / Allow (if enabled)"* — ambiguous for RLS policy coding. | Lock strictly to **`Recommend only`** in MVP; only `super_admin` commits verified status. | No (before Phase 2B RLS) |
| **AUD-SEC-05** | **Medium** | `database-design.md` — *Sec. 2.2 (`pharmacy_licences`)* | Public visibility rules for `retention_overdue`, `suspended`, or `cancelled` licences are not explicitly stated for public views/RLS. | Define explicitly: show neutral warning/status badge (not silent hide or fake active badge) when an approved pharmacy's licence lapses. | No (before Phase 2E) |

### Low-Priority Issues

| Finding ID | Severity | Affected Document & Section | Explanation | Recommended Correction *(Do Not Auto-Apply)* | Blocks Impl. / Launch? |
| :--- | :---: | :--- | :--- | :--- | :---: |
| **AUD-OPS-01** | **Low** | `technology-stack-evaluation.md` — *Sec. 2.1* | Treats both Vercel Pro and Supabase Pro under one *"Required for Commercial Prod"* label without cleanly distinguishing **ToS restriction** from **operational safeguard**. | Clarify: **Vercel Hobby → Pro** is a **provider Terms-of-Service restriction** (no commercial use). **Supabase Free → Pro** is a **recommended production safeguard** (Free allows small apps technically, but 7-day auto-pause + zero backups make it unsafe for real public use). | No |
| **AUD-DOC-01** | **Low** | `phase-1-summary.md` — *Sec. 3* | All 4 previously identified discovery-drift items remain accurately listed and visible (good). | Keep visible until synced after approval. | No |

---

## 4. Specific Audit Confirmations

- **Cost & Tech Nuance:** Verified distinction between (1) **Provider ToS** (Vercel Hobby bans commercial use), (2) **Technical Limits** (Supabase Free: 500 MB DB, 1 GB storage, 50 MB max upload, 5 GB std + 5 GB cached egress, 7-day auto-pause, no backups), (3) **Production Safeguards** (daily backups, zero pause, Spend alerts), and (4) **Client Budget Decisions** (Pro plans remain unapproved until signed off).
- **Privacy & Regulatory Alignment:** `architecture-overview.md`, `security-architecture.md`, `database-design.md`, `storage-and-data-lifecycle.md`, `architecture-risk-register.md`, and `architecture-decisions.md` all align cleanly with **`regulatory-research.md` v2.2** (`G.S.R. 843(E)`, `G.S.R. 846(E)`, `G.S.R. 892(E)`, **13 May 2027**, and unverified UP FSDA `FSDA/OC/2026-27/3208`).
- **ADR Status Integrity:** **0** ADRs falsely marked `Accepted`; `ADR-006`, `ADR-007`, and `ADR-010` remain properly `Blocked`, and the rest `Proposed`.
- **Over-/Under-engineering Check:** Architecture is right-sized (modular monolith, no premature microservices/Kubernetes/Kafka). Only minor under-specifications found are the 6 high-priority DB/Storage/Rate-limit specs listed above.

---

## 5. Open-Question Dependency Audit
All key questions (`OQ-01`–`OQ-13`, `OQ-20`–`OQ-22`) are faithfully preserved in `phase-1-summary.md` Section 4 and `database-design.md` Section 3 with **no fabricated client answers**:
- **Blocks Schema Lock / Phase 2B:** `OQ-05` (hospital PTR/PTC), `OQ-07` (stock granularity), `OQ-20` (multi-pharmacist UI), `OQ-21` (catalogue ownership).
- **Blocks Production Launch:** `OQ-01`–`OQ-04` (client/ownership/signed FSDA PDF/domain), `OQ-06` (scale/budget), `OQ-08`–`OQ-13` (ops/SLA), `OQ-22` (retention periods), paid hosting budget approval, and legal counsel review.

---

## 6. Final Validation & Implementation-Readiness Verdict

**Final Verdict: `CONDITIONAL PASS`**

The architecture is coherent, secure in direction, cost-conscious, and **nearly implementation-ready**. Before starting **Phase 2B (SQL migrations & RLS)**, VinayakAI should review and approve a targeted **Phase 1.5 correction pass** resolving:
1. `AUD-DB-01`, `AUD-DB-02`, `AUD-DB-03`, `AUD-DB-04` (DB integrity & `pharmacists` tenant-scoping)
2. `AUD-SEC-01` (stage unapproved pharmacist photos in `private_docs` before promoting to `public_media`)
3. `AUD-SEC-02` (select concrete persistent serverless rate-limiting mechanism)
4. Plus client/legal answers to `OQ-01`–`OQ-07`, `OQ-20`, `OQ-21`, and paid-tier budget approval.

> **STRICT RESTRICTIONS VERIFIED:** Zero existing discovery documents (14/14) or architecture documents (12/12) were modified. Zero code, SQL migrations, dependencies, `.env` files, Git ops, Supabase changes, or deployments were created. Only `docs/architecture/phase-1.5-independent-audit-report.md` was added. **Stopped and awaiting explicit approval from VinayakAI.**
