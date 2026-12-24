# Technology Stack Evaluation — PharmaSite

**Document Status:** Corrected — Phase 1.6 Approved Architecture Corrections (v1.1)  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.1  

> **Budget Status:** Client has **NOT** yet approved paid **Supabase Pro** or **Vercel Pro** expenditure. Everything below clearly distinguishes **technical recommendations** from **approved spend**.

---

## 1. Proposed Stack Evaluation

| Technology | Recommendation | Why Appropriate | Risks / Trade-offs | Alternatives Considered |
| :--- | :---: | :--- | :--- | :--- |
| **Next.js App Router** | **Recommended** | Server Components deliver fast, SEO-friendly public pharmacy pages with minimal client JS; built-in Server Actions, Route Handlers, and on-demand ISR (`revalidatePath`/`revalidateTag`) fit QR-scanned public pages. | App Router caching semantics require disciplined revalidation; tight coupling to Vercel optimizations if migrating later. | Remix / React Router v7, Astro + separate API, Django/Rails monolith |
| **TypeScript (strict)** | **Recommended** | End-to-end type safety across generated Supabase DB types, `zod` validation schemas, and UI props; reduces null/tenant-ID mistakes. | Minor initial boilerplate. | Plain JavaScript (rejected — unsafe for multi-tenant compliance app) |
| **Tailwind CSS** | **Recommended** | Rapid, consistent, mobile-first styling with tiny production CSS bundle; ideal for fast 4G QR landing pages. | Long class strings if components aren't extracted cleanly. | CSS Modules, MUI, Chakra UI |
| **shadcn/ui** | **Recommended** | Accessible Radix-based primitives copied into repo (zero black-box runtime lock-in); ideal for dashboards and forms. | Team owns component updates over time. | Ant Design, MUI (heavier JS bundle for public storefront) |
| **Supabase PostgreSQL** | **Recommended** | Relational integrity fits complex entities (pharmacies, licences, multi-pharmacist history, snapshots, audit logs); native **RLS** provides defense-in-depth tenant isolation. | Vendor convenience features (PostgREST/Auth hooks) create mild coupling; Free tier unsuitable for prod. | Managed RDS Postgres + Prisma/Drizzle, Neon Postgres, Firebase/Firestore (rejected — poor fit for relational compliance/audit data) |
| **Supabase Auth** | **Recommended** | Native integration with PostgreSQL `auth.uid()` inside RLS policies; built-in email verification, password reset, and TOTP MFA. | Less flexible than enterprise IdPs (SAML/SSO) without higher tiers; email rate limits on default SMTP require custom SMTP for prod. | Clerk (adds per-MAU vendor cost & extra JWT sync to Postgres RLS), Auth0 |
| **Supabase Storage** | **Recommended** | Unified RLS-controlled buckets for private compliance scans (signed URLs) and public approved images. | Egress costs if large unoptimized images are served without compression/CDN. | Cloudflare R2 / AWS S3 (lower egress at massive scale; extra infra wiring for MVP) |
| **Supabase RLS** | **Recommended (Mandatory)** | Enforces pharmacy-level tenant isolation directly at DB engine level so an app bug cannot leak another pharmacy's private data. | Complex policies require careful indexing and automated cross-tenant testing. | App-layer-only checks (rejected — single bug causes catastrophic leak) |
| **Vercel** | **Recommended (Pro Required)** | Zero-config Next.js App Router hosting, instant previews, global/India edge CDN, built-in Web Vitals. | **Hobby bans commercial use.** Pro seat pricing grows if many developers deploy. | Self-hosted Docker on VPS/ECS (higher ops burden), Netlify, Cloudflare Workers/OpenNext |
| **GitHub** | **Recommended** | Standard VCS, PR review workflow, branch protection, GitHub Actions CI for lint/typecheck/build/tests. | Standard. | GitLab, Bitbucket |

---

## 2. Hosting Terms & Cost Estimates *(Verified Pricing vs Estimates)*

### 2.1 Official Published Baseline Pricing & Restriction Types *(`AUD-OPS-01` — Excludes Taxes / GST; Subject to Change)*
| Service | Free Tier (Dev/Staging Only) | Paid Tier | Restriction Type *(Contractual vs Technical vs Safeguard)* |
| :--- | :--- | :--- | :--- |
| **Supabase** | **\$0/mo** — 500 MB DB (2 GB disk), 1 GB storage (50 MB max upload), 5 GB std + 5 GB cached egress, 50k MAU, **auto-pauses after 7 days**, **no backups** | **Pro from \$25/mo org** (includes \$10 compute credit; extra projects from \$10/mo base) — 8 GB disk, 100 GB storage, 250 GB std + 250 GB cached egress, 100k MAU, **daily backups (7-day)**, **never pauses** | **Technical / Operational Safeguard** *(NOT a commercial ToS ban — Free technically permits small apps, but 7-day auto-pause + zero backups make it unsafe for real public production)* |
| **Vercel** | **\$0/mo (Hobby)** — **Strictly non-commercial**; 100 GB Fast Data Transfer hard cap (pauses when hit) | **Pro \$20/deploying seat/mo** (includes \$20 non-rolling usage credit; free read-only viewer seats; Flat Rate CDN w/ **1 TB baseline**) | **Contractual / Provider ToS Restriction** *(Vercel Hobby strictly prohibits commercial/client use regardless of traffic)* |

### 2.2 Estimated Monthly Operating Cost *(Planning Estimates — NOT Approved Budget)*
| Scenario | Active Pharmacies | Supabase | Vercel (1 deploying seat) | Domain + Transactional Email (Est.) | Est. Monthly Total |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Dev / Testing Only** | 0 (demo) | \$0 (Free) | \$0 (Hobby — non-prod) | \$0 | **\$0/mo** |
| **MVP Production Launch** | 10–250 | \$25 | \$20 | \$5–15 | **~\$50–60/mo** |
| **Regional Growth** | 250–2,000 | \$25–50 | \$20–40 | \$15–30 | **~\$60–120/mo** |
| **Statewide Scale** | 2,000–10,000+ | \$75–250+ *(incl. compute/PITR)* | \$40–150+ | \$30–75 | **~\$145–475+/mo** |

*Assumptions:* 1 deploying developer seat; compressed pharmacist photos (≤300 KB) & licence scans (≤2 MB); cached/ISR public pages; custom SMTP (e.g., Resend) for reliable transactional emails.

---

## 3. Vendor Lock-In & Migration Considerations
- **Database:** Standard PostgreSQL 15+ — full `pg_dump` portability to RDS/Neon/self-hosted Postgres.
- **App Code:** Standard Next.js/React/TypeScript — can run in a Docker container on any cloud host (`output: 'standalone'`) if ever leaving Vercel.
- **Auth & Storage:** Moderate lock-in (user password hashes and bucket policies would need scripted migration), minimized by keeping business logic inside Next.js server modules rather than proprietary edge functions.
- **Risk Mitigation:** Keep SQL migrations versioned in repo (`supabase/migrations/` in Phase 2+) and abstract Storage/email helpers behind thin internal adapters.
