# Storage & Data Lifecycle — PharmaSite

**Document Status:** Corrected — Phase 1.6 Approved Architecture Corrections (v1.1)  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.1  

> **No Invented Legal Retention Periods:** Statutory retention periods for closed pharmacies, licence scans, departed pharmacist records, and stock snapshots have **NOT** been legally confirmed (`OQ-22`). All archival windows below are configurable placeholders awaiting legal counsel sign-off.

---

## 1. Storage Bucket Classification

| Bucket | Visibility | Object Path Convention | Contents | Max Size & Allowed Types |
| :--- | :---: | :--- | :--- | :--- |
| **`public_media`** | **Public read** (CDN) / **server-only write for photos** | `<pharmacy_id>/<category>/<uuid>.<ext>` | Approved storefront logos, storefront photos, **approved pharmacist photos promoted post-review (`AUD-SEC-01`)** | **2 MB** (`JPG`, `PNG`, `WEBP` — **no SVG**) |
| **`private_docs`** | **Private** (RLS + ≤5-min signed URLs only) | `<pharmacy_id>/<category>/<uuid>.<ext>` | Drug licence scans (Form 20/21/etc.), **pending/unapproved pharmacist photos**, ownership-transfer proofs, certificates, complaint evidence | **5 MB** (`PDF`, `JPG`, `PNG` — magic-byte & MIME validated server-side) |

---

## 2. File Upload & Access Safeguards
1. **Server-Validated Metadata:** Validate MIME type, extension, and file size before generating upload target; reject renamed executables and SVG files.
2. **Randomized Object Keys:** Store files under server-generated UUID filenames (`<pharmacy_id>/<uuid>.<ext>`); keep original display names (sanitized) only in DB metadata.
3. **Tenant-Scoped RLS:** Write/read policies verify `storage.foldername(name)[1]` matches an active `pharmacy_memberships.pharmacy_id` (or `super_admin` for `private_docs` reads).
4. **Short-Lived Signed URLs:** Private documents never receive permanent public URLs; signed URLs expire in **≤ 300 seconds (5 min)** and generate an audit log entry on admin view.
5. **Image Optimization:** Compress/resize uploaded storefront & pharmacist photos (target ≤300 KB) to control egress and speed up 4G QR page loads.

---

## 3. Document & Data Lifecycle Stages

| Data Category | Active Stage | Superseded / Departed | Closed / Erasure Requested | Retention Policy Status |
| :--- | :--- | :--- | :--- | :--- |
| **Licence Scans (`private_docs`)** | Verified current version | Retained as historical attachment (`is_current = false`) | Archived (restricted admin-only) | **Pending legal counsel (`OQ-22`)** |
| **Pharmacist Photos (`public_media`)** | Public on active pharmacy profile (notice/lawful-basis recorded) | **Removed from public bucket** promptly when pharmacist assignment ends (`effective_to` set) | Delete on verified DPDP erasure request unless legal hold applies | **Pending legal counsel (`OQ-22`)** |
| **Pharmacist Identity (`pharmacists`)** | Active assignment | Historical link retained internally | Anonymize non-exempt PII per DPDP workflow (`WF-11`) | **Pending legal counsel (`OQ-22`)** |
| **Stock Drafts (`stock_records`)** | Mutable working state | Replaced in-place on next draft edit | Archived/purged on closure | Operational only |
| **Stock Snapshots (`stock_publication_snapshots`)** | Current snapshot (`is_current = true`) | Historical read-only snapshots proving periodic updates | Archived (read-only) | **Pending legal counsel (`OQ-22`)** — consider configurable retention (e.g., 12–36 months once approved) |
| **Audit Logs (`audit_logs`)** | Append-only | Never mutated | Replace deleted actor PII with tombstone UUID; retain non-PII event log | **Pending legal counsel (`OQ-22`)** |
| **Complaint Tickets (`complaints`)** | `open` / `under_review` | `resolved` / `dismissed` | Retain resolution record; strip optional reporter contact after resolution window | **Pending legal counsel (`OQ-22`)** |

---

## 4. Backup & Recovery Strategy
- **Database Backups:**
  - **Free tier (Dev only):** None (not acceptable for production).
  - **Supabase Pro (Prod — pending budget approval):** Automated **daily physical backups** retained for **7 days** (RPO ≤ 24 h; RTO ≤ 4 h).
  - **Scale Add-On:** Enable Point-in-Time Recovery (PITR) once database size/activity justifies lower RPO (≤ 1 h).
  - **Off-Site Archive (Recommended):** Monthly encrypted logical backup (`pg_dump`) stored separately for resilience.
- **Storage Backups:** Maintain metadata consistency; plan periodic bucket replication/archive for critical `private_docs` once active pharmacies exceed MVP scale.
- **Restore Drill:** Execute **1** non-production restore drill before production launch, and **quarterly** thereafter. Record date, duration, and verification result.
