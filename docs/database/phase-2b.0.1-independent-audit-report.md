# Phase 2B.0.1 — Independent Database Readiness Audit Report

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 24, 2026  
**Audit Type:** Read-Only Independent Audit *(Zero existing files modified; zero SQL/migrations created; no fixes auto-applied)*  
**Overall Verdict:** **`CONDITIONAL PASS`** *(Database design, 10-step migration sequence, and Storage split are fundamentally sound and Phase 1.6 fixes remain intact, **but 2 High-priority RLS/PostgREST hardening items (`AUD-2B-01`, `AUD-2B-02`) and 3 Medium items (`AUD-2B-03`–`05`) must be incorporated when authoring Phase 2B.1 SQL**, alongside existing external client/legal gates.)*

---

## 1. Executive Summary & Audit Area Grades

| Area | Grade | Notes |
| :--- | :---: | :--- |
| **Database Design (20 Tables)** | **PASS** | All 6 Phase 1.6 fixes (`AUD-DB-01`–`04`, `AUD-SEC-01`, `AUD-SEC-02`) verified intact. Composite FKs, partial unique snapshot index, `FOR UPDATE` locking, and `pharmacist_registry` isolation are coherent. |
| **RLS & PostgREST Security** | **CONDITIONAL PASS** | Default-deny RLS planned on all 20 tables, **but** direct `authenticated` row `UPDATE` on `pharmacies` (`AUD-2B-01`) and direct `anon` `INSERT` on `complaints`/`privacy_requests` (`AUD-2B-05`) would allow PostgREST bypasses unless column-restricted or server-routed. |
| **Storage Security** | **PASS** *(w/ minor align)* | Private staging (`private_docs`) → server-side promotion (`public_media`) verified; `ST-01`–`ST-09` cover abuse & lawful-basis checks. |
| **Migration Sequence (001–010)** | **PASS** | Dependency order (`001`→`010`) is acyclic and clean; `004` circular `storefront_image_doc_id` FK needs explicit `ON DELETE SET NULL` spec (`AUD-2B-03`). |
| **Open Decisions (`OQ-01`–`07`, `20`–`22`)** | **PASS** | No proposed defaults converted into fake confirmed requirements. |
| **Testing Coverage** | **PASS** | 9 RLS/integrity tests + 9 Storage tests cover all key threat vectors; add seed-fixture & `db reset` test runner note (`AUD-2B-06`). |

---

## 2. Detailed Findings Register

### Critical Issues
*(0 Critical issues found.)*

### High-Priority Findings *(Must Address in Phase 2B.1 SQL Authoring)*

| Finding ID | Severity | File & Line(s) | Explanation | Required Correction *(For Phase 2B.1 SQL)* |
| :--- | :---: | :--- | :--- | :--- |
| **`AUD-2B-01`** | **High** | `docs/database/rls-test-matrix.md:18, 22, 24` | Matrix grants `pharmacy_owner` / `pharmacy_admin` direct `UPDATE` on `pharmacies`, `pharmacy_licences`, and `pharmacy_pharmacist_assignments`. In Supabase PostgREST, row-level `UPDATE` permits modifying **any** column — a user could call `/rest/v1/pharmacies` directly to set `status = 'approved_active'` or `verification_status = 'verified'`, bypassing Super Admin approval. | **Block direct client `UPDATE` on state/verification columns** via column-level `REVOKE`/`GRANT UPDATE (...)` OR deny direct table `UPDATE` in RLS and execute all updates through validated Next.js Server Actions / `SECURITY DEFINER` RPCs. |
| **`AUD-2B-02`** | **High** | `docs/database/rls-test-matrix.md:29-30`, `docs/database/database-implementation-plan.md:23` | `rls-test-matrix.md` grants `anon` direct `SELECT` on `stock_publication_snapshots` (which holds internal `published_by` user UUID) and `stock_snapshot_items`, while `010` also plans curated `public_*` views. Exposing base snapshot tables directly to `anon` leaks internal staff UUIDs. | Restrict `anon` `SELECT` **exclusively** to curated `public_*` views (excluding `published_by`, `verified_by`, `reviewed_by`, internal notes); `REVOKE SELECT` on base tables from `anon`. |

### Medium-Priority Findings

| Finding ID | Severity | File & Line(s) | Explanation | Recommended Correction |
| :--- | :---: | :--- | :--- | :--- |
| **`AUD-2B-05`** | **Medium** | `docs/database/rls-test-matrix.md:32-33` | Granting `anon` direct `INSERT` on `complaints` and `privacy_requests` allows attackers to bypass Next.js `/api/v1/...` rate limiting by calling PostgREST `/rest/v1/complaints` directly with the public anon key. | **Deny `anon` `INSERT` in RLS**; route all anonymous complaint and privacy-request submissions strictly through rate-limited Next.js API Route Handlers. |
| **`AUD-2B-03`** | **Medium** | `docs/database/database-implementation-plan.md:16-17` | Migration `004` adds composite FK `(id, storefront_image_doc_id)` onto `pharmacies` (`003`). `ON DELETE` behavior (`SET NULL` vs `RESTRICT`) is not specified. | Specify `ON DELETE SET NULL` (or `RESTRICT` with soft-delete `is_deleted`) in Migration `004` and avoid `CASCADE` on audit/history tables. |
| **`AUD-2B-04`** | **Medium** | `docs/architecture/storage-and-data-lifecycle.md:36` | Still references old table name `(`pharmacists`)` instead of `pharmacy_pharmacist_assignments` / `pharmacist_registry` (already noted in `database-implementation-plan.md:27`). | Sync line 36 in an approved doc-hygiene pass; **do not** recreate a `pharmacists` table in Phase 2B.1. |

### Low-Priority Findings

| Finding ID | Severity | File & Line(s) | Explanation | Recommended Correction |
| :--- | :---: | :--- | :--- | :--- |
| **`AUD-2B-06`** | **Low** | `docs/database/database-implementation-plan.md:13-23` | No explicit mention of deterministic test seed fixtures (Pharmacy A, Pharmacy B, Super Admin, Support Reviewer) or `supabase db reset` repeatability. | Include deterministic local-only seed script (`supabase/seed.sql` — fictional data clearly labelled) in Phase 2B. |
| **`AUD-2B-07`** | **Low** | `docs/database/storage-security-test-plan.md:15` | Storefront image promotion is phrased as *"recommended"* while `ST-03` blocks all direct member `INSERT` into `public_media`. | Make server-side promotion **mandatory for all `public_media` writes** so `ST-03` has zero exceptions. |

---

## 3. Components Safe Locally vs Blocked Pending External Approvals

| Status | Components |
| :--- | :--- |
| **Safe to Implement Locally / Dev Branch (Phase 2B.1)** | All 10 SQL migrations (`001`–`010`) with `AUD-2B-01`, `AUD-2B-02`, `AUD-2B-05`, `AUD-2B-03`, `AUD-2B-07` applied; Storage buckets + RLS; automated cross-tenant RLS & Storage test suite; clearly labelled fictional local seed data. |
| **Blocked Pending External Approvals** | Pushing/applying migrations to **production Supabase (`flqlisjpwtfgykqnffrf`)** (`OQ-01`, `OQ-02`, `OQ-06` Supabase Pro budget); enabling `enable_hospital_ptr_ptc` (`OQ-05`); enforcing non-null `quantity_optional` (`OQ-07`); locking `OQ-20` / `OQ-21` UI behavior; automated retention purge jobs (`OQ-22`); UP FSDA primary circular sign-off (`OQ-03`, `OQ-04`) and DPDP legal review (ahead of **13 May 2027**). |

---

## 4. Final Verdict & Next Step

**Verdict: `CONDITIONAL PASS`**  
Phase 2B.0 planning is **ready for local/dev Phase 2B.1 SQL implementation** once **VinayakAI** approves and directs that `AUD-2B-01`, `AUD-2B-02`, and `AUD-2B-05` (column/RPC update protection, curated-only `anon` views, and server-only `anon` form inserts) be enforced directly in the Phase 2B.1 migrations.

> **STOP:** Read-only audit complete. Zero existing files were modified, zero SQL migrations created, zero Supabase changes made, and zero Git commits/pushes performed. Awaiting explicit approval from **VinayakAI**.
