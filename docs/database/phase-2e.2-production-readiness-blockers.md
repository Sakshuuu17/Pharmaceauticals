# Phase 2E.2 — Production Readiness Blocker Register

**Project:** PharmaSite (VinayakAI)  
**Target Production Supabase (Untouched):** `https://flqlisjpwtfgykqnffrf.supabase.co`  
**Date:** December 24, 2026

---

## A. Infrastructure Blockers

| ID | Description | Why It Matters | Evidence Required for Closure | Blocks |
| --- | --- | --- | --- | --- |
| `BLK-INF-01` | Production Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) | Production fails closed (`503 RATE_LIMITER_UNAVAILABLE`) without distributed Redis across Vercel instances | Configured Upstash secrets + live multi-instance `429`/`503` verification | Production launch |
| `BLK-INF-02` | Production `MalwareScanner` AV integration | `defaultMalwareScanner` returns `scan_unavailable`, keeping uploads in `pending_scan` quarantine and blocking `public_media` promotion | Integrated ClamAV/cloud AV scanner + EICAR/clean integration test | Production launch |
| `BLK-INF-03` | Vercel Edge/CDN `no-store` verification | Local tests cannot verify Vercel Edge CDN honors `Cache-Control: no-store, private, no-cache, max-age=0` after revocation | Staging/production Vercel Edge HTTP header & revocation smoke test | Production launch |
| `BLK-INF-04` | Production environment configuration & secrets | Separate isolated keys (`SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `VERCEL_ENV=production`) required | Verified Vercel environment config (never committed) | Production launch |
| `BLK-INF-05` | Monitoring, alerting & operational verification | Need alerting on `502 STORAGE_DELETE_FAILED` (`storage_deleted_at IS NULL`), `503 RATE_LIMITER_UNAVAILABLE`, and audit failures | Configured log drains / alerts & runbook | Production launch |

---

## B. Regulatory & Legal Blockers

| ID | Description | Why It Matters | Evidence Required for Closure | Blocks |
| --- | --- | --- | --- | --- |
| `BLK-LEG-01` | Signed primary PDF of UP FSDA directive / circular `FSDA/OC/2026-27/3208` (`OQ-03`) | Confirms exact statutory disclosure fields, effective dates, and hospital rules | Signed official circular reviewed by legal counsel | Production launch |
| `BLK-LEG-02` | Shared domain vs. individual pharmacy domain legal interpretation (`OQ-04`) | Determines whether `/pharmacies/[slug]` satisfies regulatory/commercial requirements | Written legal/client confirmation | Production launch |
| `BLK-LEG-03` | DPDP Act & Rules legal review, lawful basis, consent & retention decisions (`OQ-22`) | Governs `pharmacist_registry`, pharmacist photos, privacy requests, and retention ahead of May 13, 2027 Gazette milestone | Legal sign-off on Privacy Policy, Terms, consent, and retention schedule | Production launch |

---

## C. Business & Governance Decisions

| ID | Description | Why It Matters | Evidence Required for Closure | Blocks |
| --- | --- | --- | --- | --- |
| `BLK-BUS-01` | Commissioning client identity & platform/domain/repo/data ownership (`OQ-01`, `OQ-02`) | Required for legal terms, billing, and repository/Supabase ownership | Signed client/VinayakAI agreement | Production launch |
| `BLK-BUS-02` | Hospital pharmacy PTR/PTC MVP scope & stock granularity (`OQ-05`, `OQ-07`) | Determines `enable_hospital_ptr_ptc` setting and stock UI rules | Client product sign-off | Phase 2F UI / Production |
| `BLK-BUS-03` | Multi-pharmacist launch UI & master medicine catalogue ownership (`OQ-20`, `OQ-21`) | Determines admin vs. pharmacy catalogue management workflows | Client product sign-off | Phase 2F UI / Production |
| `BLK-BUS-04` | Launch scale & Supabase Pro / Vercel Pro budget approval (`OQ-06`) | Required for production SLAs, backups, and hosting | Approved infrastructure budget | Production launch |
