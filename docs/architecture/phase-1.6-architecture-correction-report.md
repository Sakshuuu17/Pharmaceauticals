# Phase 1.6 — Architecture Correction Report

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 23, 2026  
**Source Audit:** [phase-1.5-independent-audit-report.md](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/architecture/phase-1.5-independent-audit-report.md) *(preserved untouched)*  
**Phase 1.6 Verdict:** **`CONDITIONAL PASS`** *(all 6 High-priority & 7 Medium/Low technical findings resolved in documentation; client/legal/budget gates remain open before implementation & launch)*

---

## 1. Correction Mapping (Finding → Correction → Document → Section)

### High-Priority Findings (6 / 6 Resolved in Design)
| Finding ID | Severity | Root Cause | Correction Applied | Updated Document(s) & Section(s) |
| :--- | :---: | :--- | :--- | :--- |
| **`AUD-DB-04`** | **High** | Shared global `pharmacists` table risked cross-tenant PII reads/overwrites | Replaced shared PII table with **tenant-owned `pharmacy_pharmacist_assignments`** (holds name, qual, UPPC, photo refs, lawful basis, `effective_from`/`effective_to`) + minimal admin-only **`pharmacist_registry`** (UPPC index only, zero PII/photos) for non-leaking duplicate detection. | `database-design.md` (*Sec. 1, 2.2, 4*), `workflow-architecture.md` (*WF-4*), `api-design.md` (*Sec. 3*), `architecture-decisions.md` (*ADR-004*), `architecture-risk-register.md` (*AR-02*) |
| **`AUD-SEC-01`** | **High** | Direct member upload of pharmacist photos to `public_media` risked premature CDN exposure | Redesign: pending photos upload strictly to **`private_docs`** (`pharmacist_photo_pending`); **server-only promotion** copies verified files to `public_media` (`pharmacist_photo_approved`) **only post-approval**, checking ownership, status, lawful-basis field, MIME, and magic bytes. Explicitly notes Super Admin approval ≠ DPDP lawful basis. | `security-architecture.md` (*Sec. 3*), `storage-and-data-lifecycle.md` (*Sec. 1*), `database-design.md` (*Sec. 2.2, 2.4*), `api-design.md` (*Sec. 3, 4*), `workflow-architecture.md` (*WF-4*), `architecture-decisions.md` (*ADR-005*) |
| **`AUD-DB-02`** | **High** | No uniqueness guard preventing dual `is_current = true` snapshots under race | Added partial unique index **`UNIQUE (pharmacy_id) WHERE is_current = true`** + row-level lock (`SELECT ... FROM pharmacies WHERE id = $1 FOR UPDATE`) inside single atomic publish transaction with rollback safety. | `database-design.md` (*Sec. 2.3, 4*), `workflow-architecture.md` (*WF-6*) |
| **`AUD-DB-03`** | **High** | Single-column FKs allowed cross-tenant entity/document references | Added **`UNIQUE (pharmacy_id, id)`** targets & **composite FKs `(pharmacy_id, ...)`** for `storefront_image_doc_id`, `document_id`, `photo_doc_id`, `public_photo_doc_id`, `pharmacy_medicine_id`, and `snapshot_id`. | `database-design.md` (*Sec. 2.1–2.4, 4*), `architecture-risk-register.md` (*AR-02*) |
| **`AUD-DB-01`** | **High** | `stock_snapshot_items` lacked direct `pharmacy_id` and duplicate-medicine guard | Added direct **`pharmacy_id`** column (composite FKs to both `stock_publication_snapshots` and `pharmacy_medicines`), **`UNIQUE (snapshot_id, pharmacy_medicine_id)`**, and index `(pharmacy_id, snapshot_id)` for fast join-free RLS. | `database-design.md` (*Sec. 2.3*), `workflow-architecture.md` (*WF-6*) |
| **`AUD-SEC-02`** | **High** | In-memory rate limits fail across stateless Vercel serverless instances | Prohibited in-memory prod limiters; recommended **Vercel WAF + Upstash Redis** (sliding-window; fail-closed on auth/mutations, fail-open w/ alert on cached public reads; Postgres counter noted only for low-volume fallback). No paid service purchased. | `security-architecture.md` (*Sec. 4*), `deployment-and-operations.md` (*Sec. 2*), `architecture-risk-register.md` (*AR-13*), `architecture-decisions.md` (*ADR-011*) |

### Medium & Low-Priority Findings (7 / 7 Resolved in Design)
| Finding ID | Severity | Correction Applied | Updated Document(s) & Section(s) |
| :--- | :---: | :--- | :--- |
| **`AUD-DB-05`** | **Medium** | Standardized terminology: registration creates base `user_profiles` row (no role param); onboarding creates `pharmacy_memberships.member_role = 'owner'`. | `api-design.md` (*Sec. 2*), `database-design.md` (*Sec. 2.1*) |
| **`AUD-DB-06`** | **Medium** | Added **`pharmacy_slug_history`** (`old_slug` unique, never reassigned) for printed QR continuity on approved slug changes. | `database-design.md` (*Sec. 1, 2.1*) |
| **`AUD-DB-07`** | **Medium** | Added all 10 missing endpoint contracts: `GET /api/health`, `GET /pharmacy/profile`, `GET /pharmacy/licences`, `GET /pharmacy/pharmacists`, `DELETE /pharmacy/medicines/:id`, `GET /pharmacy/documents/:id/signed-url`, `GET /admin/users`, `GET /admin/pharmacies/:id`, `GET /admin/conflicts`, `POST /admin/pharmacies/:id/reactivate`. | `api-design.md` (*Sec. 1, 3, 4*) |
| **`AUD-SEC-03`** | **Medium** | Added explicit audit-logging requirement for **audit-log exports** and **DPDP data exports** + identity-verification requirement before releasing any DPDP export package. | `role-permission-matrix.md` (*Sec. 2*), `api-design.md` (*Sec. 1, 4*) |
| **`AUD-SEC-04`** | **Medium** | Locked optional `support_reviewer` strictly to **`Recommend only`** (cannot independently approve, reject, verify, suspend, or reactivate). | `role-permission-matrix.md` (*Sec. 1, 2*), `api-design.md` (*Sec. 4*) |
| **`AUD-SEC-05`** | **Medium** | Defined public licence visibility: show neutral warning/status badge for `retention_overdue`, `suspended`, or `cancelled` licences (never silently hide or show as active/verified; zero scan URLs). | `database-design.md` (*Sec. 2.2*) |
| **`AUD-OPS-01`** | **Low** | Distinguished **Vercel Hobby → Pro** (*contractual ToS ban on commercial use*) from **Supabase Free → Pro** (*technical/operational production safeguard*: 7-day auto-pause & zero backups). | `technology-stack-evaluation.md` (*Sec. 2.1*) |

---

## 2. Security Reassessment (Post-Correction Design)

> **Important:** A sound design blueprint is **not** proof of implementation security. Technical verification requires automated RLS tests, upload-abuse tests, and code review during Phase 2.

| Area | Design Posture | Residual Risk / Next Verification |
| :--- | :---: | :--- |
| **Tenant Isolation & Composite FKs** | Strong | Must verify actual SQL policies + composite FKs via automated cross-tenant test suite (Phase 2B). |
| **Pharmacist Privacy & Ghost Detection** | Strong | Minimal `pharmacist_registry` prevents cross-store PII leaks; duplicate UPPC manual review remains human-operated. |
| **Storage Publication Controls** | Strong | Must verify Storage RLS rejects direct member writes to `public_media` for pharmacist photos & checks magic bytes on upload. |
| **Stock Publication Concurrency** | Strong | Verify row lock + partial unique index under concurrent test publishes in staging. |
| **Distributed Rate Limiting** | Strong | Requires actual provisioning/config of Vercel WAF / Upstash Redis before launch (not yet approved/purchased). |
| **Super Admin & Audit Logs** | Strong | Enforcing TOTP MFA & zero `UPDATE`/`DELETE` grants must be tested in Phase 2C/2G. |
| **Public Data Exposure** | Strong | Legal review still required for pharmacist photo lawful basis (ahead of **13 May 2027**). |

---

## 3. New Assumptions & Remaining Client / Legal Approvals
- **No paid services purchased/configured** (`Supabase Pro`, `Vercel Pro`, `Upstash Redis`, custom SMTP).
- **Still blocking implementation / launch:** `OQ-01`–`OQ-07`, `OQ-20`, `OQ-21`, `OQ-22`, signed primary UP FSDA PDF(s) (`1 Oct` & `6 Oct 2026` / `FSDA/OC/2026-27/3208`), legal counsel sign-off on DPDP lawful basis & Terms/Privacy, and approved production infrastructure budget.

---

## 4. Final Validation Summary
- `docs/discovery/`: **14/14** original documents **untouched**.
- `docs/architecture/phase-1.5-independent-audit-report.md`: **untouched** (audit trail preserved).
- All **6** High-priority + **7** Medium/Low findings addressed in `docs/architecture/` v1.1 docs.
- Zero application code, `package.json`, dependencies, SQL migrations, `.env` files, Git ops, Supabase access, or secrets created.

**Final Verdict: `CONDITIONAL PASS`** — Technical architecture defects identified in Phase 1.5 are now **resolved in documentation**; verdict remains `CONDITIONAL PASS` solely due to unresolved **external client, legal, and budget approval gates**. **Stopped and awaiting explicit approval from VinayakAI.**
