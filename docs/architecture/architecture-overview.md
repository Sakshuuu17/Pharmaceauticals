# Architecture Overview — PharmaSite

**Document Status:** Draft — Phase 1 Architecture & Technical Planning  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.0  

> **Regulatory & Scope Notice:** Signed primary copies of the reported UP FSDA instruments (1 Oct 2026 directive and 6 Oct 2026 circular `FSDA/OC/2026-27/3208`) remain unavailable. This architecture treats reported transparency features as **configurable platform capabilities**, **not** confirmed legal mandates, and excludes online medicine ordering, checkout, payments, and prescription processing from MVP.

---

## 1. System Architecture Goals

1. **Public Read Transparency (Zero Login):** Fast, mobile-first, SEO-friendly public pharmacy pages accessible via directory search or printed billing-counter QR codes without authentication barriers.
2. **Strict Multi-Tenant Isolation:** Pharmacy A must **never** read, infer, or mutate Pharmacy B's private records, drafts, or documents — enforced independently at **both** the server layer and PostgreSQL **Row Level Security (RLS)**.
3. **Regulatory Configurability:** Store disclosure toggles (e.g., stale-stock threshold, optional hospital PTR/PTC display fields, pharmacist duty timings) as configuration rather than hardcoded legal assumptions.
4. **Honest Stock Semantics:** Publish explicit point-in-time stock snapshots with server-generated UTC timestamps (displayed in IST) and stale-data warnings; never imply real-time POS inventory.
5. **Auditability & Privacy:** Append-only audit logs for sensitive mutations and DPDP-conscious personal-data separation (ahead of the **13 May 2027** Gazette commencement milestone for applicable DPDP Act/Rules provisions — subject to legal counsel review).
6. **Lean Commercial Operations:** Managed serverless stack minimizing ops burden without compromising security to stay on free tiers.

---

## 2. High-Level Component Diagram

```mermaid
flowchart TB
    subgraph Clients["Users & Clients"]
        Public["Public Visitor / Patient / Inspector\n(Mobile Browser / QR Scan)"]
        PhAdmin["Pharmacy Owner / Admin / Staff\n(Authenticated Browser)"]
        SuAdmin["Super Admin\n(Authenticated + MFA)"]
    end

    subgraph Vercel["Vercel Platform (Pro Required for Commercial Production)"]
        CDN["Edge CDN & Cache\n(Public ISR / Revalidated Pages)"]
        NextApp["Next.js App Router\n(Server Components, Route Handlers, Server Actions)"]
        MW["Middleware / Session Refresh\n(@supabase/ssr HTTP-only Cookies)"]
    end

    subgraph Supabase["Supabase Platform (Official Project: flqlisjpwtfgykqnffrf)"]
        Auth["Supabase Auth\n(Email/Pass, TOTP MFA, Recovery)"]
        PG["PostgreSQL Database\n(Default-Deny RLS, Constraints, Audit Log)"]
        Storage["Supabase Storage\n(Public Approved Media vs Private Docs)"]
    end

    subgraph External["Supporting Operational Services (Future Approved)"]
        Email["Transactional Email\n(Verification, Alerts, Recovery)"]
        Mon["Uptime & Error Monitoring"]
    end

    Public --> CDN
    CDN --> NextApp
    PhAdmin --> MW
    SuAdmin --> MW
    MW --> NextApp

    NextApp -->|"Public Read (Curated Views / Published Only)"| PG
    NextApp -->|"User-Scoped SSR Client (JWT + RLS)"| PG
    NextApp -->|"Auth / Session Verification"| Auth
    NextApp -->|"Public URL (Approved) / <=5-min Signed URL (Private)"| Storage
    NextApp -.->|"Server-Only Notifications"| Email
    NextApp -.->|"Telemetry / Errors"| Mon
```

---

## 3. Application Boundaries

| Surface | Route Group (Proposed) | Auth Boundary | Data Access Mode |
| :--- | :--- | :--- | :--- |
| **Public Storefront** | `/(public)/` — `/`, `/pharmacies`, `/pharmacies/[slug]`, `/medicines`, `/about`, `/contact`, `/privacy`, `/terms` | **None (Anonymous)** | Curated read-only public views / `published` status only. Zero private docs, drafts, internal notes, or owner personal contacts. |
| **Authentication** | `/(auth)/` — `/login`, `/register`, `/forgot-password`, `/reset-password` | Public entry; rate-limited | Supabase Auth SSR cookie flow. Generic responses prevent email enumeration. |
| **Pharmacy Admin** | `/(dashboard)/pharmacy/` | Authenticated + verified active membership in **one** `pharmacy_id` | User-scoped Supabase client enforcing RLS + server-side membership check on every mutation. |
| **Super Admin** | `/(dashboard)/admin/` | Authenticated + `super_admin` role in protected DB table + **MFA required (prod)** | Server-verified role check; privileged mutations audited; private docs viewed via ≤5-min signed URLs. |

---

## 4. Frontend vs Backend Responsibilities

| Layer | Responsibilities | Must NOT Do |
| :--- | :--- | :--- |
| **Client Components (Browser)** | Form UX, client-side validation hints, interactive filters, QR preview/download, optimistic UI feedback | Never hold `SERVICE_ROLE_KEY`, never decide authorization, never query private tables directly assuming security |
| **Next.js Server Components / Actions / Route Handlers** | Authoritative input validation (`zod`), session/role/membership checks, atomic mutation orchestration, audit-log writes, signed URL generation, cache revalidation (`revalidatePath`/`revalidateTag`) | Never trust client-supplied `role`, `pharmacy_id`, or `is_verified` flags |
| **Supabase PostgreSQL + RLS** | Source of truth, referential integrity, unique/check constraints, **defense-in-depth tenant isolation**, immutable audit records | Never expose tables with RLS disabled |
| **Supabase Storage** | Physical object storage separated into public approved-media and private compliance-document buckets with path-prefixed RLS | Never store private licence scans in a public bucket |

---

## 5. Key Request & Data Flows

1. **Public QR Scan (`GET /pharmacies/[slug]`):**
   - Browser requests canonical slug → Vercel CDN serves cached/revalidated Server Component HTML containing firm identity, verification status, conditional licence info, active public pharmacist(s), published stock snapshot, IST `last_updated_at` timestamp, stale warning (>7 days), and disclaimer. Zero auth round-trip required.
2. **Pharmacy Admin Stock Publication (`POST` / Server Action):**
   - Authenticated request → Middleware refreshes cookie → Server verifies session & active membership for `pharmacy_id` → Validates draft items → Executes single PostgreSQL transaction committing a new `stock_publication_snapshots` row + updating published items + writing `audit_logs` entry → Calls `revalidatePath('/pharmacies/[slug]')`.
3. **Super Admin Document Inspection:**
   - Authenticated `super_admin` (with MFA) requests document view → Server verifies role → Generates **≤5-minute signed URL** from private Storage bucket → Logs document-view audit event → Browser displays preview without making the file public.

---

## 6. Deployment Architecture (Proposed — Not Yet Configured)

- **Official GitHub Repo:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` *(local directory currently uninitialized; connect safely only in an approved future phase)*.
- **Official Supabase Project:** `https://flqlisjpwtfgykqnffrf.supabase.co` *(production requires Supabase Pro once approved; use separate dev/staging branch/project so tests never touch production data)*.
- **Hosting:** Vercel (`main` → Production, PRs → Preview deployments). **Vercel Pro required for commercial production.**
- **Environments:** Local → Preview/Staging → Production (strict env var separation).

---

## 7. Major Architectural Decisions (Summary)
See [architecture-decisions.md](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/architecture/architecture-decisions.md) for full ADRs (`ADR-001`–`ADR-010`). Key pillars: modular monolith (Next.js App Router), PostgreSQL RLS defense-in-depth, explicit stock snapshot publishing, multi-pharmacist temporal history (`effective_from`/`effective_to`), config-driven optional hospital/regulatory fields, and public/private Storage bucket split.
