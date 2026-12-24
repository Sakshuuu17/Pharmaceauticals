# Phase 2D Security Risk Register — PharmaSite

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2D.0 — Planning Only  
**Date:** December 24, 2026  

---

| Risk ID | Threat / Risk | Attack / Failure Scenario | Planned Mitigation | Target Subphase |
| :--- | :--- | :--- | :--- | :---: |
| **WF-R01** | **Cross-Tenant IDOR on Profile / Docs** | Pharmacy A `owner` passes Pharmacy B's `pharmacyId` or `documentId` | `requirePharmacyMembership(['owner','admin'], targetPharmacyId)` + composite FKs + RLS `is_pharmacy_member` | 2D.1–2D.3 |
| **WF-R02** | **Self-Approval / Status Manipulation** | Applicant sends `status: 'approved_active'` on onboarding or PostgREST `PATCH` | Server ignores client `status`; PostgreSQL column-level `UPDATE` denies `status` to `authenticated` | 2D.1 |
| **WF-R03** | **MIME Spoofing / Polyglot Upload** | Attacker renames `.exe` or `<svg><script>` to `.pdf` / `.png` | Server-side magic-byte inspection (`%PDF-`, JPEG/PNG/WebP headers) + UUID filename (`AUD-2B3-02`) | 2D.3 |
| **WF-R04** | **Unapproved Document Public Exposure** | Pending licence scan or storefront image leaked via public URL | All uploads go to `private_docs`; served via ≤300s signed URLs; `public_media` written only by server promotion | 2D.3 |
| **WF-R05** | **Orphaned Storage Blobs on DB Error** | File uploads to `private_docs` but `documents` DB insert fails | Immediate compensating `storage.remove([objectPath])` on DB failure | 2D.3 |
| **WF-R06** | **Support Reviewer Over-Privilege** | `support_reviewer` calls approval/verification endpoint | `requireGlobalRole('super_admin')` on all decision/verify/promotion routes | 2D.1 / 2D.3 |
| **WF-R07** | **Legal Identity Bypass Post-Approval** | Approved pharmacy changes `legal_name` or `address_line` without re-review | Server locks legal fields post-approval; edits require `re_verification` application | 2D.2 |
| **WF-R08** | **Nested Page Guard Gap (`AUTH-AUD-09`/`10`)** | Nested `/pharmacy/*` page lacks direct `requirePharmacyMembership()` or `try/catch` | Enforce `requirePharmacyMembership()` + safe `401`/`403` handler in every nested page | 2D.1 / 2D.2 |
| **WF-R09** | **No Malware Scanner Locally** | Valid-header PDF contains embedded malware | Magic-byte + size limits locally; external AV/malware scanning flagged for production | Prod Gate |
