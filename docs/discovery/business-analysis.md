# Business Analysis & Technical Evaluation — PharmaSite

**Document Status:** Draft — Phase 0 Discovery  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.0  

---

## 1. Business Value Proposition

PharmaSite delivers a centralized, production-grade digital transparency and discovery platform tailored to pharmacies in Uttar Pradesh.

| Value Dimension | Benefit to Pharmacies | Benefit to Public & Patients | Benefit to Platform Operator / Association |
| :--- | :--- | :--- | :--- |
| **Accessibility** | Turnkey public web page & printable billing-counter QR code without hiring a web developer | Instant mobile access (no login/OTP) to store details, pharmacist credentials, and published stock | Standardized data model across all 75 UP districts |
| **Trust & Verification** | Clearly labelled verification status after document review | Reduced risk of encountering unverified or opaque retail outlets | Centralized moderation, licence expiry tracking, and audit logs |
| **Operational Simplicity** | Simple dashboard for profile edits and weekly stock updates | Search by pharmacy name, district/city, or medicine | Low-overhead multi-tenant SaaS operations on managed cloud infrastructure |
| **Risk Containment** | Information-only scope avoids e-pharmacy licensing ambiguity | Clear "last updated" timestamps prevent false live-stock assumptions | Strict separation of public vs private records and role-based access |

---

## 2. Target Users & Commercial Model Options

### 2.1 Target Users
- **Patients & General Public (UP):** Checking store authenticity, pharmacist presence, address/hours, and recently published medicine availability.
- **Visiting Inspectors / Regulators (Read-Only Public View):** Scanning the counter QR code to inspect published licence details, pharmacist credentials, and stock timestamps without logging in.
- **Independent Pharmacy Owners & Staff:** Onboarding stores, uploading compliance documents, publishing weekly stock, printing QR standees.
- **Association / Platform Administrators:** Reviewing submissions, verifying documents, handling suspensions/complaints, monitoring stock freshness.

### 2.2 Potential Onboarding & Commercial Models (To Be Confirmed by Client)
| Model | Description | Pros | Cons |
| :--- | :--- | :--- | :--- |
| **Association-Sponsored Directory** | Association covers platform infrastructure; member pharmacies onboard free or via annual membership | Fast adoption, unified branding | Association bears 100% of operating & verification costs |
| **Annual SaaS Subscription per Pharmacy** | Pharmacies pay a fixed annual/monthly fee (e.g., for hosted page, QR kit, stock updates) | Predictable recurring revenue, funds ongoing support | Slower initial adoption; requires billing/invoicing process (outside MVP app) |
| **Freemium / Tiered** | Basic public compliance page free; hospital PTR/PTC modules or POS integrations paid | Low barrier to entry | Higher product & support complexity |

> **Note:** Payment processing and automated subscription billing are **explicitly excluded from MVP**. Any commercial fee collection in Phase 1 should happen offline/externally until legally and commercially approved.

---

## 3. Responsibilities Matrix

| Responsibility | Proposed Owner | Notes |
| :--- | :--- | :--- |
| **Platform Ownership & Domain** | Client (TBD — see `assumptions-and-open-questions.md`) | Must be confirmed before production setup |
| **Pharmacy Onboarding & Outreach** | Association Representatives / Field Team + Self-Service Portal | Self-service portal reduces manual data entry |
| **Document Verification (Licences & UPPC)** | Super Admin / Authorized Verification Team | Platform provides workflow; humans verify authenticity against official UP FSDA / UPPC records |
| **Ongoing Profile & Weekly Stock Updates** | Each Pharmacy Admin | Automated reminders can nudge overdue updates |
| **Technical Hosting, Security & Patches** | VinayakAI (during contract) / Client IT | Requires SLA and post-launch maintenance agreement |
| **Legal & Regulatory Sign-Off** | Client's Legal Counsel | VinayakAI does not provide legal certification |

---

## 4. MVP Scope vs Deferred Features

### 4.1 In-Scope for MVP (Phase 1+ Delivery)
- Public storefront: Homepage, Pharmacy Directory, search & district/location filters, individual public pharmacy pages (`/pharmacies/[slug]`), medicine search, published stock with timestamps, QR code access, About/Contact/Privacy/Terms pages.
- Pharmacy Admin dashboard: Onboarding wizard, profile editing, licence submission, pharmacist submission (including photo), medicine catalogue, stock management & explicit publish action, printable QR code generator, activity log, account security (password/MFA readiness).
- Super Admin dashboard: Overview metrics, registration approval/rejection queue, licence & pharmacist verification checklists, suspend/reactivate workflows, user management, master medicine category management, stale-stock monitoring, immutable audit log viewer, platform settings.
- Security foundation: RBAC, strict tenant isolation via Supabase RLS, private document storage buckets, server-side input validation, rate limiting, audit logging.

### 4.2 Explicitly Excluded / Deferred
| Feature | Reason for Exclusion / Deferral |
| :--- | :--- |
| **Online medicine ordering / cart / checkout** | E-pharmacy rules are not finalized in India; creates major Drugs & Cosmetics Act / Consumer Protection liability |
| **Payment processing** | Out of scope for information/disclosure platform; introduces PCI/payment compliance burden |
| **Prescription upload & digital dispensing** | High-risk PHI/health data & statutory dispensing restrictions under Pharmacy Act, 1948 Section 42 |
| **POS / ERP billing auto-sync** | High variance across local pharmacy billing software; consider CSV upload in Phase 1.5, API sync in Phase 2 |
| **Custom domain per pharmacy** | Operational/DNS/SSL complexity; use shared platform domain + slug (`/pharmacies/[slug]`) for MVP |
| **Native iOS/Android apps** | Mobile-responsive web + PWA/QR satisfies counter access at much lower cost |
| **Automated UP FSDA / UPPC API verification** | No public official verification API confirmed; manual verification workflow required in MVP |
| **Multi-branch enterprise chains** | Single-pharmacy-per-admin simplifies MVP tenant isolation |
| **Hospital PTR/PTC pricing tables** | Pending client confirmation on whether hospital pharmacies are in MVP scope |

---

## 5. Infrastructure Cost Analysis & Free-Tier Limitations

Figures below reflect publicly published pricing as of late 2026 (verify live billing pages prior to procurement; prices are in USD and exclude applicable Indian GST/taxes).

### 5.1 Supabase *(Verified from `supabase.com` pricing — subject to change; excludes taxes)*
| Tier | Cost | Database | Auth (MAU) | Storage | Egress | Idle Pause | Backups |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Free** | \$0/mo | 500 MB limit (fixed 2 GB disk, shared CPU / ~500 MB RAM) | 50,000 MAU | 1 GB (50 MB max file size) | **5 GB standard + 5 GB cached** | **Auto-pauses after 7 days inactivity** | **None** |
| **Pro** | From \$25/mo per org (includes \$10 compute credit; additional projects from \$10/mo base) | 8 GB disk (\$0.125/GB overage) | 100,000 MAU (\$0.00325/MAU overage) | 100 GB (\$0.0213/GB overage) | **250 GB standard** (\$0.09/GB) **+ 250 GB cached** (\$0.03/GB) | Never | Daily (7-day retention) |

**Critical Free-Tier Limitation for Production:**  
- **No automated backups** and **7-day inactivity pause** make Supabase Free **unsuitable for production**.  
- Even a single district Drug Inspector hitting a paused project receives an outage/error. Production **requires at least Supabase Pro (\$25/mo)**.
- **Storage sizing note (Estimate):** If 1,000 pharmacies each upload a 2 MB drug licence PDF/image + 1 MB pharmacist photo + 1 MB certificate = ~4 GB — already **4× the Free Tier 1 GB limit**.

### 5.2 Vercel *(Verified from `vercel.com` pricing & fair-use guidelines — subject to change; excludes taxes)*
| Tier | Cost | Commercial Use | Fast Data Transfer (Bandwidth) | Exceeding Limits |
| :--- | :--- | :--- | :--- | :--- |
| **Hobby** | \$0/mo | **Strictly Prohibited** (personal/non-commercial only; anyone earning money from project requires Pro) | 100 GB/mo (hard cap) | **Project/feature pauses until next 30-day cycle** |
| **Pro** | \$20/deploying seat/mo (includes \$20/mo non-rolling usage credit; **read-only viewer seats free**) | **Permitted** (subject to Fair Use Guidelines) | Flat Rate CDN tier (includes **1 TB baseline Fast Data Transfer**; on-demand overage ~\$0.15/GB beyond included credits/tier) | On-demand billing; Spend Management alerts available |

**Critical Free-Tier Limitation for Production:**  
- Because PharmaSite is a **commercial client project**, deploying production on **Vercel Hobby violates Vercel's Terms of Service**. Production **requires Vercel Pro (\$20/seat/mo minimum)**.
- **Fair Use Note:** Pro prohibits using Vercel as a proxy/VPN, hot-linked media CDN, scraper, or unauthorized load-testing target.

### 5.3 Estimated Monthly Baseline Costs (Production)

| Scale Scenario | Pharmacies | Supabase | Vercel | Domain & Email (Est.) | Estimated Total / Mo |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Dev / Staging Only** | 0 (demo) | \$0 (Free) | \$0 (Hobby — non-commercial dev) | \$0 | **\$0/mo** |
| **MVP Production Launch** | 10–250 | \$25 (Pro) | \$20 (Pro, 1 seat) | ~\$5–15 (domain + transactional email e.g. Resend) | **~\$50–60/mo** |
| **Regional Growth (UP)** | 250–2,000 | \$25–50 (Pro + compute/storage) | \$20–40 (Pro + bandwidth) | ~\$15–30 | **~\$60–120/mo** |
| **Statewide Scale** | 2,000–10,000+ | \$75–250+ (Pro + larger compute, PITR add-on) | \$40–150+ (Pro + seats/egress) | ~\$30–75 | **~\$145–475+/mo** |

*Note: Point-in-Time Recovery (PITR) on Supabase is a paid add-on above Pro base; evaluate once database exceeds a few hundred active pharmacies.*

---

## 6. Technical Architecture Research & Stack Evaluation

This section evaluates the proposed stack and provides recommendations **only** (no implementation).

### 6.1 Stack Evaluation

| Layer | Proposed Technology | Verdict | Rationale & Caveats |
| :--- | :--- | :--- | :--- |
| **Framework** | Next.js App Router | **Recommended** | Supports Server Components (fast SEO-friendly public pharmacy pages with zero client JS overhead for static compliance info), Route Handlers, Server Actions, and ISR/caching for public stock pages. |
| **Language** | TypeScript (strict mode) | **Recommended** | Strong type safety across database rows (generated Supabase types), validation schemas (`zod`), and UI contracts. |
| **Styling & UI** | Tailwind CSS + shadcn/ui | **Recommended** | Accessible, composable components with small bundles; accelerates dashboard and public storefront consistency. |
| **Database** | Supabase PostgreSQL | **Recommended** | Relational integrity fits pharmacies → licences → pharmacists → medicines → stock snapshots → audit logs. Use PostgreSQL Row Level Security (RLS) for defense-in-depth tenant isolation. |
| **Auth** | Supabase Authentication | **Recommended** | Email/password (with optional MFA via TOTP) for admins; strong session management with `@supabase/ssr` using HTTP-only cookies. No login needed for public visitors. |
| **Storage** | Supabase Storage | **Recommended** | Separate **public bucket** (approved pharmacist photos, pharmacy storefront images) from **private buckets** (licence PDFs, identity docs, verification attachments) served only via short-lived signed URLs to authorized roles. |
| **Tenant Isolation** | Supabase RLS | **Recommended** | Mandatory backstop so even an application bug cannot leak Pharmacy A's private data to Pharmacy B. Every private table scoped by `pharmacy_id` linked to `auth.uid()` membership; Super Admin checked via secure role lookup (never trusting client claims). |
| **Hosting** | Vercel | **Recommended (Pro)** | Native Next.js App Router support, preview deployments from GitHub, edge caching. **Must use Pro plan for commercial production.** |
| **VCS / CI** | GitHub | **Recommended** | Branch protection on `main`, PR reviews, CI checks (lint, typecheck, build) before merging. |

### 6.2 Recommended Architecture Patterns (For Phase 1 Design)

1. **Public vs Private Data Separation:**
   - Expose public directory/profile/stock data via **explicitly curated public views or public columns** (e.g., excluding private licence scan URLs, proprietor phone/email if marked private, internal review notes, draft stock, and audit logs).
   - Never expose raw service-role keys to the browser; `SUPABASE_SERVICE_ROLE_KEY` must remain server-only.
2. **Role & Permission Architecture:**
   - Roles: `public` (anonymous), `pharmacy_admin` (scoped to one `pharmacy_id`), `super_admin` (platform-wide).
   - Store role assignments in a dedicated database table protected by RLS (users cannot self-assign `super_admin`).
3. **Server-Side Mutations & Validation:**
   - Route sensitive state transitions (approval, rejection, suspension, verification, stock publication) through Server Actions or Route Handlers that re-check auth, role, and ownership, validate inputs with strict schemas (e.g., `zod`), and write an immutable audit log entry.
4. **QR Code Strategy:**
   - Generate deterministic QR codes pointing to canonical public URLs (`https://<platform-domain>/pharmacies/[slug]`). Use an opaque/stable slug so minor name edits don't break printed counter standees (or maintain slug redirect history).
5. **Caching & Stock Freshness:**
   - Use On-Demand Revalidation (`revalidatePath` / `revalidateTag`) when a pharmacy publishes stock or a Super Admin updates verification status, ensuring fast CDN delivery **and** immediate visibility of newly published data.
6. **Suggested Repository Organization (Future Phase 1):**
   - `src/app/(public)/` — Public storefront & pharmacy pages
   - `src/app/(auth)/` — Login, register, account recovery
   - `src/app/(dashboard)/pharmacy/` — Pharmacy Admin portal
   - `src/app/(dashboard)/admin/` — Super Admin portal
   - `src/components/` — Shared UI, public, pharmacy, admin components
   - `src/lib/` — Supabase clients (`server`, `browser`), auth helpers, validation schemas, QR utilities
   - `supabase/migrations/` — Versioned SQL migrations (created only in Phase 1+)
   - `docs/discovery/` — Phase 0 documentation (current phase)
   - `docs/architecture/` — Phase 1 architecture specs (future)

---

## 7. Maintenance & Ongoing Operational Needs
- **Dependency & Security Updates:** Monthly npm/Next.js security patching.
- **Database Monitoring:** Weekly check of storage usage, egress, slow queries, and backup success.
- **Content & Stock Hygiene:** Automated monitoring for pharmacies whose published stock exceeds the 7-day freshness threshold.
- **Licence Expiry Alerts:** Automated reminders (e.g., 60 / 30 / 7 days before licence retention or pharmacist registration renewal dates).
- **Support Channel:** Defined contact path for onboarding help, account recovery, and public correction reports.

---

## 8. Key Recommendation Summary
The proposed stack (**Next.js App Router + TypeScript + Tailwind CSS + shadcn/ui + Supabase + Vercel Pro + GitHub**) is technically well-suited, cost-efficient, and production-ready for PharmaSite. Proceed to Phase 1 architecture **only after** client confirmation on critical open questions in [assumptions-and-open-questions.md](file:///Users/sakshamsrivastava/Downloads/Pharmaceauticals/docs/discovery/assumptions-and-open-questions.md).
