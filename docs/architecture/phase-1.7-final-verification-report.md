# Phase 1.7 — Final Architecture Verification Report

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 23, 2026  
**Verification Type:** Independent Read-Only Verification of All 13 Phase 1.5 Audit Findings  
**Final Verdict:** **`CONDITIONAL PASS`** *(All **13/13** technical architecture findings verified resolved in actual documents; verdict remains `CONDITIONAL PASS` strictly because **external client, legal, and budget approval gates** remain open prior to Phase 2 implementation.)*

---

## 1. Audit Scope & Method

Independently inspected the **actual live text** of all `docs/architecture/` v1.1 documents (and cross-checked `docs/discovery/` references) rather than trusting `phase-1.6-architecture-correction-report.md`. Ran targeted cross-document searches confirming zero stale pre-1.6 phrasing remains. **Zero existing documents were modified.**

---

## 2. Individual Verification of All 13 Phase 1.5 Findings

| Finding ID | Orig. Sev. | Verified In Actual Docs | Cross-Doc Consistent? | Residual Risk / Implementation Note | Result |
| :--- | :---: | :--- | :---: | :--- | :---: |
| **`AUD-DB-01`** | **High** | `database-design.md` (`stock_snapshot_items`: direct `pharmacy_id`, `UNIQUE (snapshot_id, pharmacy_medicine_id)`, composite FKs, index `(pharmacy_id, snapshot_id)`) & `workflow-architecture.md` (`WF-6`) | ✅ Yes | Test query plan & RLS index usage in Phase 2B | **PASS** |
| **`AUD-DB-02`** | **High** | `database-design.md` (`UNIQUE (pharmacy_id) WHERE is_current = true` + `SELECT ... FOR UPDATE` row lock inside single tx) & `workflow-architecture.md` (`WF-6`) | ✅ Yes | Verify concurrent double-publish test in staging (Phase 2B/2F) | **PASS** |
| **`AUD-DB-03`** | **High** | `database-design.md` (`UNIQUE (pharmacy_id, id)` targets + composite FKs for `storefront_image_doc_id`, `document_id`, `photo_doc_id`, `public_photo_doc_id`, `pharmacy_medicine_id`, `snapshot_id`) & `AR-02` | ✅ Yes | Confirm Postgres `ON DELETE` rules (avoid `CASCADE` deleting audit history!) in Phase 2B SQL | **PASS** |
| **`AUD-DB-04`** | **High** | `database-design.md` (tenant-owned `pharmacy_pharmacist_assignments` + minimal admin-only `pharmacist_registry`), `workflow-architecture.md` (`WF-4`), `api-design.md`, `ADR-004`, `AR-02` | ✅ Yes | **Note:** `normalized_uppc_no` is still an identifiable number under DPDP — restrict strictly to `super_admin`/server & cover in `OQ-22` legal review | **PASS** *(w/ DPDP note)* |
| **`AUD-DB-05`** | **Medium** | `api-design.md` (`POST /auth/register` creates base `user_profiles`, no role param) & `database-design.md` (`pharmacy_memberships.member_role = 'owner'`) | ✅ Yes | None | **PASS** |
| **`AUD-DB-06`** | **Medium** | `database-design.md` (`pharmacy_slug_history`, unique `old_slug`, cannot reassign) | ✅ Yes | Wire 301 redirect lookup during Phase 2E routing | **PASS** |
| **`AUD-DB-07`** | **Medium** | `api-design.md` (all 10 endpoints present: `/api/health`, `/pharmacy/profile`, `/pharmacy/licences`, `/pharmacy/pharmacists`, `DELETE /pharmacy/medicines/:id`, `/pharmacy/documents/:id/signed-url`, `/admin/users`, `/admin/pharmacies/:id`, `/admin/conflicts`, `/admin/pharmacies/:id/reactivate`) | ✅ Yes | Define exact JSON response schemas during Phase 2 implementation | **PASS** |
| **`AUD-SEC-01`** | **High** | `security-architecture.md` (*Sec. 3*: no direct member upload of pharmacist photos to `public_media`; staging in `private_docs` → server promotion post-approval), `storage-and-data-lifecycle.md`, `database-design.md`, `api-design.md`, `workflow-architecture.md`, `ADR-005` | ✅ Yes | Consider applying same staging check to storefront logos in Phase 2 (low risk) | **PASS** |
| **`AUD-SEC-02`** | **High** | `security-architecture.md` (*Sec. 4*: in-memory prohibited; Vercel WAF + Upstash Redis; fail-closed on auth/mutations, fail-open w/ alert on cached reads), `deployment-and-operations.md`, `AR-13`, `ADR-011` | ✅ Yes | Select & fund Upstash Redis/WAF tier before prod launch | **PASS** *(config pending launch)* |
| **`AUD-SEC-03`** | **Medium** | `role-permission-matrix.md` & `api-design.md` (audit logged on exports; verified-ID check before releasing DPDP exports) | ✅ Yes | Document concrete manual ID-check SOP before Phase 2G | **PASS** |
| **`AUD-SEC-04`** | **Medium** | `role-permission-matrix.md` & `api-design.md` (`support_reviewer` locked strictly to `Recommend only`) | ✅ Yes | None | **PASS** |
| **`AUD-SEC-05`** | **Medium** | `database-design.md` (*Sec. 2.2*: neutral warning/status badge for `retention_overdue`, `suspended`, `cancelled` licences; zero scan URLs) | ✅ Yes | Align badge copy with legal counsel before launch | **PASS** |
| **`AUD-OPS-01`** | **Low** | `technology-stack-evaluation.md` (*Sec. 2.1*: Vercel Hobby → Pro = *Contractual/ToS ban*; Supabase Free → Pro = *Technical/Operational safeguard*) | ✅ Yes | None | **PASS** |

---

## 3. Deep Security & Database Integrity Reassessment

1. **`pharmacist_registry` Privacy & Identifiability:** Stores zero photo, name, or contact details — drastically reducing blast radius. **Important residual note:** Because a UPPC registration number can still identify a specific individual, treat `pharmacist_registry` as restricted server/admin data with strict purpose limitation (conflict detection only), zero public/pharmacy read access, and retention/erasure coverage under `OQ-22`.
2. **`pharmacy_pharmacist_assignments` Isolation & History:** All PII, document refs, lawful-basis records, and temporal history (`effective_from`/`effective_to`) are strictly tenant-owned per `pharmacy_id`. Ownership transfer revokes the outgoing owner's `pharmacy_memberships` row immediately without exposing prior owner's private documents.
3. **Storage Publication Controls:** Pending pharmacist photos are completely isolated in `private_docs` until server-side promotion checks ownership, approval status, lawful-basis record, MIME type, and magic bytes. Super Admin approval is explicitly separated from establishing a DPDP lawful basis.
4. **Stock Publication Concurrency:** `FOR UPDATE` row lock + partial unique index `UNIQUE (pharmacy_id) WHERE is_current = true` + single DB transaction cleanly eliminates dual-current snapshots and half-published lists.
5. **Composite Foreign Keys:** Every key tenant-owned reference uses `(pharmacy_id, id)` composite FK integrity at the PostgreSQL layer, ensuring DB-level enforcement independent of API validation.
6. **Distributed Rate Limiting:** Stateless in-memory limiters are banned; Vercel WAF + Upstash Redis provides durable distributed limits with sensible fail-closed/fail-open split.

*(Reminder: A verified blueprint is **not** proof of secure deployed code — automated RLS, concurrency, and upload-abuse tests remain mandatory in Phase 2.)*

---

## 4. Implementation Readiness & Classification of Remaining Decisions

| Category | Items |
| :--- | :--- |
| **A. Must resolve before Phase 2B implementation (schema lock)** | `OQ-05` (hospital PTR/PTC in MVP?), `OQ-07` (stock bands vs integer counts), `OQ-20` (multi-pharmacist launch UI), `OQ-21` (shared vs isolated medicine catalogue) |
| **B. Can resolve during implementation (approved assumptions)** | Exact API JSON payloads, `pharmacy_slug_history` 301 handler, storefront-logo staging check, concrete ID-verification SOP for DPDP exports, exact SQL `ON DELETE` clauses |
| **C. Must resolve before production launch** | `OQ-06` (scale/compute sizing), `OQ-08`–`OQ-13` (ops staffing, onboarding, SLA, billing), `OQ-22` (retention schedule incl. `pharmacist_registry`), custom SMTP setup, Upstash Redis/Vercel WAF provisioning |
| **D. Requires client approval** | `OQ-01`–`OQ-02` (legal client identity, domain, GitHub/Supabase/data ownership), paid hosting budget (**Supabase Pro** + **Vercel Pro** + **Upstash Redis**), Phase 2 start authorization |
| **E. Requires legal counsel** | Signed primary UP FSDA PDF(s) (`1 Oct` & `6 Oct 2026` / `FSDA/OC/2026-27/3208`), `OQ-04` (shared domain vs standalone domains), DPDP lawful basis for pharmacist photos & `pharmacist_registry` (ahead of **13 May 2027**), official eGazette inspection (`G.S.R. 843(E)`, `846(E)`, `892(E)`), post-2017 Rule 63 amendments, historical UP Pharmacy Act notification, Terms & Privacy Policy |

---

## 5. Final Validation & Verdict

- **Discovery documents (`docs/discovery/`):** **14/14** untouched.
- **Prior architecture documents (`docs/architecture/`):** **14/14** untouched.
- **New file created:** `docs/architecture/phase-1.7-final-verification-report.md` only (**15 files total** in `docs/architecture/`).
- **Code, SQL, dependencies, `.env`, Supabase, Git, deploys, purchases:** **None performed.**

**Final Verdict: `CONDITIONAL PASS`** — Every single one of the **13/13** technical architecture findings from Phase 1.5 is verified **PASS** in the actual documentation. No high-priority database or security design gap remains unresolved. Only **external client, legal, and budget approval gates** remain open before beginning Phase 2.

**STOP:** Awaiting explicit approval from **VinayakAI** before proceeding to Phase 2.
