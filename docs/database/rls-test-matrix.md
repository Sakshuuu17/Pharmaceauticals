# RLS & Authorization Test Matrix — PharmaSite (Phase 2B.0)

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 24, 2026  
**Version:** 1.0  

Every table in `public` **must** have `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`. Default posture = **DENY ALL** unless an explicit policy grants access.

---

## 1. Per-Table Access Classification Matrix

| Table | `public` (Anon) | `pharmacy_owner` (Own `pharmacy_id`) | `pharmacy_admin` / `staff` (Own `pharmacy_id`) | `support_reviewer` *(Opt.)* | `super_admin` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **`user_profiles`** | Deny | `SELECT`/`UPDATE` own row (not `status`) | `SELECT`/`UPDATE` own row | `SELECT` (review) | `SELECT`/`UPDATE` |
| **`user_roles`** | Deny | Deny *(read own only)* | Deny *(read own only)* | Deny *(read own only)* | `SELECT` + server-guarded write |
| **`platform_settings`** | Safe public keys only | Safe public keys only | Safe public keys only | Read | `SELECT`/`UPDATE` |
| **`pharmacies`** | Via curated public view (`approved_active` + neutral suspended/closed status) | `SELECT`/`UPDATE` own (legal fields via server workflow) | `SELECT`/`UPDATE` own (non-legal) | `SELECT` | `SELECT`/`UPDATE` |
| **`pharmacy_slug_history`** | `SELECT` (301 redirect only) | `SELECT` own | `SELECT` own | `SELECT` | `SELECT`/`INSERT` (server) |
| **`pharmacy_memberships`** | Deny | `SELECT` own pharmacy | `SELECT` own | `SELECT` | `SELECT` + server-guarded transfer |
| **`pharmacy_applications`** | Deny | `SELECT`/`INSERT` own | `SELECT`/`INSERT` own | `SELECT` (recommend note) | `SELECT`/`UPDATE` (decision) |
| **`pharmacy_licences`** | Via curated public view (verified/warning status only; **no scan ID**) | `SELECT`/`INSERT` own | `SELECT`/`INSERT` own | `SELECT` | `SELECT`/`UPDATE` |
| **`pharmacist_registry`** | **Deny** | **Deny** *(zero cross-store leakage!)* | **Deny** | **Deny** *(uses scoped `get_assignment_conflict_summary(id)` only — `SQL-AUD-03`)* | `SELECT` |
| **`pharmacy_pharmacist_assignments`** | Via curated public view (`verified` & `is_active` only) | `SELECT`/`INSERT` own (`effective_to` via server) | `SELECT`/`INSERT` own | `SELECT` | `SELECT`/`UPDATE` |
| **`medicine_categories`** | `SELECT` (`is_active = true`) | `SELECT` (`is_active = true`) | `SELECT` | `SELECT` | All |
| **`medicines`** | `SELECT` (`is_verified_master = true`) | `SELECT` | `SELECT` | `SELECT` | All |
| **`pharmacy_medicines`** | Via curated public view (`approved_active` + `is_active`) | `SELECT`/`INSERT`/`UPDATE` own | `SELECT`/`INSERT`/`UPDATE` own | `SELECT` | `SELECT`/`UPDATE` |
| **`stock_records`** *(Draft)* | **Deny** | `SELECT`/`INSERT`/`UPDATE` own | `SELECT`/`INSERT`/`UPDATE` own | `SELECT` | `SELECT` |
| **`stock_publication_snapshots`** | `SELECT` (`is_current = true` & `approved_active`) | `SELECT` own (history); `INSERT` via atomic RPC only | `SELECT` own; `INSERT` via RPC | `SELECT` | `SELECT` |
| **`stock_snapshot_items`** | `SELECT` (via current snapshot of `approved_active`) | `SELECT` own; `INSERT` via RPC only | `SELECT` own; `INSERT` via RPC | `SELECT` | `SELECT` |
| **`documents`** | Public metadata via approved view only | `SELECT`/`INSERT` own (`private_docs` only) | `SELECT`/`INSERT` own (`private_docs` only) | `SELECT` | `SELECT` + server photo promotion |
| **`complaints`** | `INSERT` (server rate-limited); **no `SELECT`!** | `SELECT` sanitized own summary only | Deny | `SELECT`/`UPDATE` (triage) | `SELECT`/`UPDATE` |
| **`privacy_requests`** | `INSERT` (server rate-limited); **no `SELECT`!** | `SELECT` own request status only | `SELECT` own | Deny | `SELECT`/`UPDATE` |
| **`audit_logs`** | **Deny** | `SELECT` safe own `pharmacy_id` activity only | `SELECT` safe own `pharmacy_id` activity | `SELECT` (limited) | `SELECT` only (**0 `UPDATE`/`DELETE`**) |

---

## 2. Automated Database & RLS Test Scenarios (Mandatory in Phase 2B)

1. **Cross-Tenant Isolation (Pharmacy A vs Pharmacy B):** Pharmacy A JWT attempting `SELECT`/`INSERT`/`UPDATE`/`DELETE` on Pharmacy B's `pharmacies`, `pharmacy_licences`, `pharmacy_pharmacist_assignments`, `stock_records`, `documents`, `audit_logs` returns **0 rows / permission denied**.
2. **Anonymous Public Boundary:** Anon client querying `stock_records`, `documents` (`private_docs`), `pharmacist_registry`, `complaints`, `privacy_requests`, `audit_logs`, or `pending_review` pharmacies receives **0 rows**.
3. **Privilege Escalation:** Authenticated user attempting `INSERT`/`UPDATE` into `user_roles` (`super_admin`), `pharmacy_memberships` (for Pharmacy B), or setting `pharmacies.status = 'approved_active'` directly via PostgREST fails with RLS error.
4. **Support Reviewer Boundary:** `support_reviewer` JWT attempting to approve/reject/suspend a pharmacy or update `user_roles` / `platform_settings` fails.
5. **Composite FK Integrity:** Direct SQL/RPC insert linking Pharmacy A's `pharmacy_licences.document_id` or `stock_records.pharmacy_medicine_id` to Pharmacy B's row fails with `23503` FK violation.
6. **Concurrent Stock Publication (`scripts/test-stock-concurrency.mjs`):** Two independent authenticated sessions dispatch `publish_stock_snapshot(pharmacy_id)` concurrently via `Promise.all` (see `local-database-setup.md` for overlap note & local `supabase db reset` cleanup), verifying **exactly one** `is_current = true` snapshot and matching `stock.published` audit count.
7. **Audit Log Immutability & Rollback:** `UPDATE` or `DELETE` on `audit_logs` fails for `anon`, `authenticated`, and `super_admin` JWTs; `public._test_fail_stock_audit()` in-transaction trigger proves failed audit insert rolls back `stock_publication_snapshots`, `last_stock_published_at`, and `audit_logs`.
8. **Ownership Transfer Cutoff:** Immediately after `ownership_transfer` deactivates Owner A (`is_active = false`), Owner A's JWT returns 0 rows / denied on all Pharmacy A private tables.
9. **DPDP Erasure / Tombstone:** Anonymizing departed pharmacist PII / actor ID preserves `audit_logs` row count and referential integrity without retaining erased PII.
10. **Conflict Summary & Actor Spoof Guards:** `pharmacy_owner` cannot call `get_assignment_conflict_summary`; `super_admin` cannot spoof `platform_settings.updated_by`.
