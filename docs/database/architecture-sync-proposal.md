# Architecture Sync Proposal — `AUD-2B-04` (Phase 2B.1)

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 24, 2026  

> **Purpose:** Per Phase 2B.1 strict rules (*"Do not silently edit approved architecture"*), this proposal records the exact single-line documentation correction needed for **`AUD-2B-04`** so it can be approved without altering `docs/architecture/` unprompted.

---

## Proposed Correction
- **File:** `docs/architecture/storage-and-data-lifecycle.md`
- **Line:** `36`
- **Current Text:**
  ```markdown
  | **Pharmacist Identity (`pharmacists`)** | Active assignment | Historical link retained internally | Anonymize non-exempt PII per DPDP workflow (`WF-11`) | **Pending legal counsel (`OQ-22`)** |
  ```
- **Proposed Replacement:**
  ```markdown
  | **Pharmacist Identity (`pharmacy_pharmacist_assignments` & `pharmacist_registry`)** | Active assignment | Historical link retained internally | Anonymize non-exempt PII per DPDP workflow (`WF-11`) | **Pending legal counsel (`OQ-22`)** |
  ```
- **Reason:** Aligns with `docs/architecture/database-design.md` (v1.1) and Phase 2B.1 Migration `006`, which replaced the shared `pharmacists` table with tenant-owned `pharmacy_pharmacist_assignments` and minimal admin-only `pharmacist_registry` (`AUD-DB-04`).
