# Phase 2B.3 — Local Database Environment Setup & Runtime Verification Report

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 24, 2026  
**Executive Verdict:** **`PASS`** *(Isolated local Supabase stack started cleanly on `127.0.0.1:55321`/`55322`, all 10 migrations + fictional seed applied, live schema/grants/views/buckets verified, **33/33 pgTAP assertions passed**, **both concurrency test runs passed**, **all 6 Storage HTTP API checks passed**, and all static quality/secret checks passed. Production Supabase, Vercel, and GitHub remain completely untouched.)*

---

## 1. Environment & Isolation Details
- **OS:** macOS `26.5.1` (Build `25F80`)
- **Docker:** Docker Desktop `4.101.0`, Docker Engine **`29.10.1`** (running)
- **Supabase CLI:** `/opt/homebrew/bin/supabase` (**v3.1.0**)
- **Node.js / npm:** `v24.21.0` / `11.19.0`
- **Local Project Isolation:** `supabase status` confirmed **`"linked_project": null`**; isolated `pharmasite-local` stack running on `5532x` ports (`55321` API, `55322` DB, `55323` Studio, `55324` Mailpit) with zero collision against any other local container. `.env.example` only (no `.env.local`).
- **Production Confirmation:** **Production Supabase (`flqlisjpwtfgykqnffrf`) was NOT accessed, linked, or modified.**

---

## 2. Migration Results (`supabase start` — All 10/10 Passed)
1. `20261224000001_extensions_and_enums.sql` — **PASS**
2. `20261224000002_identity_and_roles.sql` — **PASS**
3. `20261224000003_pharmacies_and_memberships.sql` — **PASS**
4. `20261224000004_documents_and_storage_links.sql` — **PASS**
5. `20261224000005_applications_and_licences.sql` — **PASS**
6. `20261224000006_pharmacists_and_assignments.sql` — **PASS**
7. `20261224000007_medicine_catalogue.sql` — **PASS**
8. `20261224000008_stock_and_snapshots.sql` — **PASS**
9. `20261224000009_complaints_privacy_and_audit.sql` — **PASS**
10. `20261224000010_public_views_and_storage_buckets.sql` — **PASS**
- **Seed (`supabase/seed.sql`):** **PASS** (2 fictional pharmacies: `demo-awadh-medical-lucknow` `approved_active`, `demo-kashi-chemist-varanasi` `pending_review`)

---

## 3. Live Schema, Views & Storage Verification
- **Public Tables & RLS:** `20` public tables, **`20/20` with `relrowsecurity = true`**.
- **Curated Public Views (`5`):** `public_pharmacy_licences`, `public_pharmacy_pharmacists`, `public_pharmacy_profiles`, `public_pharmacy_slug_redirects`, `public_published_stock`.
- **Storage Buckets (`2`):**
  - `private_docs`: `public = false`, `file_size_limit = 5242880` (5 MB), `allowed_mime_types = {application/pdf, image/jpeg, image/png}`
  - `public_media`: `public = true`, `file_size_limit = 2097152` (2 MB), `allowed_mime_types = {image/jpeg, image/png, image/webp}`

---

## 4. pgTAP Results (`supabase test db`)
- **Planned Assertions:** **33**
- **Executed Assertions:** **33**
- **Passed / Failed:** **33 Passed / 0 Failed** (`Files=1, Tests=33 ... Result: PASS`)
- Verified: RLS on 20 tables, `anon` denied base `pharmacies`/snapshots/complaints/privacy, column-level `UPDATE` guards, `app_internal` helper isolation, `legal_name`/`issued_on`/`retention_due_on` omitted, `temporarily_unpublished` hidden, `handle_new_user` trigger, Pharmacy A vs B isolation, `pharmacist_registry` vs `support_reviewer` vs `super_admin`, `get_assignment_conflict_summary` denied to owner, atomic `stock.published` audit + `public._test_fail_stock_audit()` rollback (`last_stock_published_at` unchanged), `platform_settings.updated_by` spoof rejected, composite FK `23503`, `private_docs` DB RLS + malformed 36-char path `42501`, and `public_media` direct write `42501`.

---

## 5. Multi-Connection Concurrency Results (`scripts/test-stock-concurrency.mjs`)
- **Run 1:** `PASS: Concurrent publish (2/2 succeeded), 1 current snapshot invariant held, audit count = 2.`
- **Run 2:** `PASS: Concurrent publish (2/2 succeeded), 1 current snapshot invariant held, audit count = 2.`
- **Cleanup & Retained Records:** Uses a disposable timestamped pharmacy per run; preserves `audit_logs` retention & `ON DELETE RESTRICT` FKs (disposable `demo-conc-*` pharmacies/users remain in local DB until `supabase db reset`).

---

## 6. Storage HTTP API Results (`scripts/test-storage-http-api.mjs`)
1. **Authorized `private_docs` upload (`< 5 MB` PDF):** **PASS**
2. **Authorized `private_docs` download (byte-length verified):** **PASS**
3. **Cross-tenant `private_docs` upload/download denial + `public_media` direct client upload denial:** **PASS**
4. **Disallowed MIME type (`image/svg+xml`) rejected:** **PASS**
5. **Oversized (`> 5 MB`) upload rejected:** **PASS**
6. **Signed URL works before 1s expiry (`200`), fails after expiry (`!= 200`), anonymous public URL to `private_docs` denied (`!= 200`):** **PASS**

---

## 7. Static Quality Checks & Secret Scan
| Command | Exit Code | Result |
| :--- | :---: | :--- |
| `node scripts/validate-migrations.mjs` | **0** | `PASS: Validated 10 migrations, 20/20 RLS-enabled tables, and all mandatory audit controls.` |
| `npm run format:check` | **0** | `All matched files use Prettier code style!` |
| `npm run lint` | **0** | 0 errors, 0 warnings |
| `npm run typecheck` | **0** | `tsc --noEmit` 0 errors |
| Secret Scan (`grep` across `src/`, `supabase/`, `scripts/`, `docs/`, `.env.example`) | **0** | `No secrets found` |

---

## 8. Files Modified or Created in Phase 2B.3
- **Modified:** `supabase/config.toml` (isolated `5532x` local ports + `[local_smtp]` + `analytics.enabled = false`)
- **Created:** `scripts/test-storage-http-api.mjs` (6-check local Storage HTTP API suite)
- **Updated:** `docs/database/phase-2b.3-local-runtime-verification-report.md` *(this report)*

## 9. Remaining Risks, Limitations & Deployment Status
- Local DB contains disposable test records from concurrency & Storage runs; run `supabase db reset` before manual local UI testing if a clean seed state is desired.
- External gates (`OQ-01`–`OQ-07`, `OQ-20`–`OQ-22`, signed UP FSDA circular, DPDP legal review, paid **Supabase Pro** / **Vercel Pro** budget) remain open before any production push.
- **Production Supabase (`flqlisjpwtfgykqnffrf`):** **NOT TOUCHED.**
- **Vercel:** **NOT DEPLOYED.**
- **GitHub:** **NOT PUSHED.**

## 10. Recommended Next Step
Review Phase 2B.3 results and authorize **Phase 2B closure commit/push** (if desired) or **Phase 2C — Authentication & Role-Based Access Control** against the verified local Supabase environment.

**STOP:** Phase 2B.3 is complete. Awaiting explicit approval from **VinayakAI**.
