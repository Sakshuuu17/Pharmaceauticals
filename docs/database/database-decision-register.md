# Database Decision Register — PharmaSite (Phase 2B.0)

**Project:** PharmaSite  
**Agency:** VinayakAI  
**Date:** December 24, 2026  
**Version:** 1.0  

> **Policy:** Proposed architectural defaults are **NOT** approved business or legal decisions. Every open question below retains its true status (`BLOCKED`, `PROPOSED`, or `CONFIRMED`).

---

## 1. Decision Lock Register (`OQ-01` to `OQ-07`, `OQ-20` to `OQ-22`)

| OQ ID | Decision Needed | Why It Affects the Database | Proposed Architecture Default | Risk of Choosing Incorrectly | Client / Legal Review Needed? | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **`OQ-01`** | Actual commissioning client legal entity name, address, signatory | Governs tenant/platform branding defaults, legal Terms/Privacy data controller attribution | Fictional planning entity (*UPICPA*) in seed/docs only | Misattribution of Data Fiduciary / legal controller in `privacy_requests` & metadata | **Client** | **BLOCKED** *(before prod data/launch; safe for schema)* |
| **`OQ-02`** | Platform, domain, GitHub, Supabase, and data ownership | Governs billing/project ownership & DB data-controller accountability | Client owns production Supabase/domain once confirmed | Ownership disputes at launch or handover | **Client** | **BLOCKED** *(before prod setup)* |
| **`OQ-03`** | Signed primary PDF(s) of UP FSDA `1 Oct 2026` directive & `6 Oct 2026` circular `FSDA/OC/2026-27/3208` | Determines whether specific columns (e.g., duty timings, stock counts, hospital PTR/PTC, domain) are legally mandatory | Keep unverified fields nullable & controlled via `platform_settings` | Hardcoding unverified rules forces costly migrations or non-compliant UI | **Client + Legal Counsel** | **BLOCKED** *(before launch; provisional schema safe)* |
| **`OQ-04`** | Shared platform domain (`/pharmacies/[slug]`) vs individual pharmacy domains | Governs `pharmacies.slug`, `pharmacy_slug_history`, and optional custom-domain columns | Shared domain + immutable `slug` + `pharmacy_slug_history` (`ADR-006`) | Adding custom-domain routing/mapping tables mid-build if individual domains are mandated | **Client + Legal Counsel** | **BLOCKED** *(before launch; provisional schema safe)* |
| **`OQ-05`** | Hospital-attached / in-patient pharmacy PTR/PTC scope in MVP vs Phase 2 | Governs `pharmacy_type` enum usage and `ptr_optional` / `ptc_optional` / `mrp_optional` columns on `pharmacy_medicines` | Nullable columns + `platform_settings.enable_hospital_ptr_ptc` flag (`ADR-008`) | Prematurely forcing PTR/PTC on retail stores OR omitting hospital columns needed at launch | **Client** | **PROPOSED** *(provisional schema safe; confirm before UI build)* |
| **`OQ-06`** | Expected pharmacy count (M1 / M6 / M12–24) & Supabase/Vercel Pro budget | Governs compute tier, PITR backups, indexing, and whether prod stays on Supabase Pro | Target MVP 10–250 stores on **Supabase Pro (\$25/mo+)** (`ADR-007`) | Free tier auto-pauses (7d) & has **0 backups**; under-sizing causes slow search | **Client (Budget)** | **BLOCKED** *(before prod launch; dev/local schema unaffected)* |
| **`OQ-07`** | Stock granularity: availability bands (`In`/`Low`/`Out`) vs exact integer quantities | Governs `stock_records.quantity_optional` & `stock_snapshot_items.quantity_optional` nullability/UI | `availability_status` enum required + `quantity_optional` nullable | Collecting/exposing wrong stock precision or violating primary circular wording | **Client + Legal Counsel** | **PROPOSED** *(provisional schema safe; confirm before UI build)* |
| **`OQ-20`** | Multiple pharmacists per pharmacy at launch | Governs `pharmacy_pharmacist_assignments` (`primary`/`shift`/`relief`, `effective_from`/`effective_to`) | Multi-pharmacist temporal model (`ADR-004`) | Single-pharmacist schema cannot represent shift pharmacists without breaking migrations | **Client** | **PROPOSED** *(provisional schema already supports both 1 and N)* |
| **`OQ-21`** | Medicine catalogue ownership: shared master `medicines` vs isolated per-pharmacy entries | Governs `medicines` table necessity and `pharmacy_medicines.medicine_id` FK nullability | Hybrid schema (`medicines` master + nullable FK + custom fields, `ADR-010`) | Choosing wrong governance breaks statewide medicine search or slows onboarding | **Client** | **BLOCKED** *(confirm before Phase 2F UI; hybrid schema safe for 2B)* |
| **`OQ-22`** | Data retention periods for closed pharmacies, licence scans, departed pharmacists, stock snapshots, & `pharmacist_registry` | Governs scheduled purge/anonymization jobs and legal-hold rules in `privacy_requests` | Soft-delete/archive flags only — **zero hard-coded statutory retention years** | Prematurely purging legally required records OR illegally retaining PII past DPDP limits (13 May 2027) | **Client + Legal Counsel** | **BLOCKED** *(before automated purge/prod launch)* |

---

## 2. Safe-to-Proceed vs Blocked Summary for Phase 2B

- **Safe to build in Phase 2B (Core Foundation Schema — Provisional Defaults):**
  - Core identity, RBAC (`user_profiles`, `user_roles`), `pharmacies`, `pharmacy_slug_history`, `pharmacy_memberships`, `pharmacy_applications`, `pharmacy_licences`, `pharmacist_registry`, `pharmacy_pharmacist_assignments`, `medicine_categories`, hybrid `medicines` + `pharmacy_medicines`, `stock_records`, `stock_publication_snapshots`, `stock_snapshot_items`, `documents`, `complaints`, `privacy_requests`, `audit_logs`, `platform_settings`, plus Storage buckets & RLS policies.
- **Must remain gated / feature-flagged / deferred until explicit Client + Legal sign-off:**
  - Enabling `platform_settings.enable_hospital_ptr_ptc` (`OQ-05`)
  - Enforcing `quantity_optional` non-null (`OQ-07`)
  - Automated data-purge / retention cron jobs (`OQ-22`)
  - Production Supabase (`flqlisjpwtfgykqnffrf`) schema push & Supabase Pro upgrade (`OQ-06` / `ADR-007`) — **Phase 2B should target local Supabase / non-production dev branch first until approved!**
