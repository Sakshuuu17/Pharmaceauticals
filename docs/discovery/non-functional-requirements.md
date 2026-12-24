# Non-Functional Requirements — PharmaSite

**Document Status:** Draft — Phase 0 Discovery  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.0  

All targets below are measurable acceptance criteria for production launch (MVP) and future scaling.

---

## 1. Performance

| ID | Metric | Target | Measurement Method |
| :--- | :--- | :--- | :--- |
| **NFR-PERF-01** | Largest Contentful Paint (LCP) — Public pages | **≤ 2.5 s** on 4G mobile | Lighthouse CI / Vercel Web Vitals (p75) |
| **NFR-PERF-02** | Interaction to Next Paint (INP) | **≤ 200 ms** | Real-user monitoring (p75) |
| **NFR-PERF-03** | Cumulative Layout Shift (CLS) | **≤ 0.1** | Lighthouse CI (p75) |
| **NFR-PERF-04** | Time to First Byte (TTFB) — Cached public pharmacy page | **≤ 400 ms** (India region) | Synthetic checks / curl |
| **NFR-PERF-05** | Search API response time (directory & medicines) | **p95 ≤ 500 ms** at 1,000 pharmacies / 100k stock rows | Load test & Postgres `EXPLAIN ANALYZE` |
| **NFR-PERF-06** | QR code landing load | **≤ 3.0 s** interactive on throttled 4G | Mobile device test via QR scan |

---

## 2. Security

| ID | Requirement | Measurable Target / Gate |
| :--- | :--- | :--- |
| **NFR-SEC-01** | Transport & Encryption | **100%** HTTPS (TLS 1.2+) across all routes; HSTS enabled; encryption at rest on managed DB/storage |
| **NFR-SEC-02** | Tenant Isolation Test | **0** cross-tenant read/write/delete leaks across automated RLS test matrix (Pharmacy A vs Pharmacy B vs Anonymous vs Super Admin) |
| **NFR-SEC-03** | RLS Coverage | **100%** of application tables have RLS enabled with explicit least-privilege policies |
| **NFR-SEC-04** | Secret Exposure | **0** committed secrets, `.env` files, or client-bundled `SERVICE_ROLE` keys (verified via automated secret scanning & build check) |
| **NFR-SEC-05** | Dependency Vulnerabilities | **0** unresolved *Critical* or *High* CVEs in production dependencies prior to release |
| **NFR-SEC-06** | Signed URL Expiry | Private compliance document signed URLs expire in **≤ 5 minutes** (300 seconds) |
| **NFR-SEC-07** | Security Headers | Strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` |
| **NFR-SEC-08** | Upload Limits | Max **5 MB** per document/image; strict MIME/magic-byte allowlist (`PDF`, `JPG`, `PNG`, `WEBP` as appropriate) |
| **NFR-SEC-09** | Super Admin MFA | **100%** of production `super_admin` accounts enrolled in MFA (TOTP) |

---

## 3. Reliability & Availability

| ID | Requirement | Target |
| :--- | :--- | :--- |
| **NFR-REL-01** | Public Storefront Uptime | **≥ 99.5%** monthly (MVP on Vercel Pro + Supabase Pro); target **99.9%** at scale |
| **NFR-REL-02** | No Inactivity Pausing | **0** auto-pause events in production (requires Supabase Pro, never Free tier) |
| **NFR-REL-03** | Graceful Error Handling | All server/network failures display friendly user-facing error UI with retry; zero unhandled white screens |
| **NFR-REL-04** | Health Monitoring | Automated uptime check polling public homepage every **5 minutes** with alerting to ops contact |

---

## 4. Accessibility

| ID | Requirement | Target |
| :--- | :--- | :--- |
| **NFR-ACC-01** | Standard Compliance | **WCAG 2.1 Level AA** across public storefront and core dashboard workflows |
| **NFR-ACC-02** | Lighthouse Accessibility Score | **≥ 90** on Homepage, Directory, and Pharmacy Profile |
| **NFR-ACC-03** | Keyboard & Focus Navigation | **100%** of interactive controls reachable and operable via keyboard with visible focus indicators |
| **NFR-ACC-04** | Contrast & Typography | Text contrast ratio **≥ 4.5:1** (normal text) and **≥ 3:1** (large text); readable base font ≥ 14–16 px |
| **NFR-ACC-05** | Screen Reader Labels | Alt text on pharmacist photos/logos, semantic headings (`h1`–`h3`), explicit form `<label>` associations, ARIA attributes on modals/alerts |

---

## 5. Scalability

| ID | Dimension | MVP Launch Target | 12–24 Month Growth Target |
| :--- | :--- | :--- | :--- |
| **NFR-SCA-01** | Registered Pharmacies | Up to **500** pharmacies | **10,000+** pharmacies across all 75 UP districts |
| **NFR-SCA-02** | Stock Records | Up to **100,000** active rows | **5,000,000+** rows (with proper indexing & pagination) |
| **NFR-SCA-03** | Concurrent Public Visitors | **100** concurrent users | **2,000+** concurrent users (cached/ISR public pages absorb spikes) |
| **NFR-SCA-04** | Pagination Discipline | **100%** of directory, medicine, stock, and audit lists paginated (default **20–50** rows/page; no unbounded queries) | Same |

---

## 6. Maintainability

| ID | Requirement | Target |
| :--- | :--- | :--- |
| **NFR-MNT-01** | Type Safety | TypeScript `strict: true`; **0** `any` escapes in auth, RLS, or payment-adjacent logic; generated Supabase DB types checked into repo |
| **NFR-MNT-02** | Automated Checks (CI) | Every PR runs `lint`, `typecheck`, `build`, and unit/validation tests; merge blocked on failure |
| **NFR-MNT-03** | Schema Migrations | **100%** of DB schema & RLS changes tracked in versioned SQL migrations (`supabase/migrations/`); zero ad-hoc untracked production console edits |
| **NFR-MNT-04** | Documentation | README setup guide, architecture doc, and runbooks kept in sync with codebase |

---

## 7. Backup & Recovery

| ID | Requirement | Target |
| :--- | :--- | :--- |
| **NFR-BCK-01** | Recovery Point Objective (RPO) | **≤ 24 hours** (daily automated backups on Supabase Pro); **≤ 1 hour** once PITR add-on is enabled at scale |
| **NFR-BCK-02** | Recovery Time Objective (RTO) | **≤ 4 hours** for full database/app restoration |
| **NFR-BCK-03** | Backup Retention | **≥ 7 days** minimum (Supabase Pro default); export periodic encrypted logical backups for long-term compliance archive |
| **NFR-BCK-04** | Restore Drill | Execute and document at least **1** test restore in a non-production environment prior to launch, and **quarterly** thereafter |

---

## 8. Mobile Responsiveness

| ID | Requirement | Target |
| :--- | :--- | :--- |
| **NFR-MOB-01** | Breakpoint Support | Flawless rendering across **320 px**, **375 px**, **768 px**, **1024 px**, and **1440 px+** viewports |
| **NFR-MOB-02** | Touch Targets | Interactive buttons, links, and filters **≥ 44 × 44 px** tap target size on mobile |
| **NFR-MOB-03** | Horizontal Overflow | **0** unintended horizontal scroll on core public pages (tables gracefully wrap/scroll within card containers or switch to card layout) |
| **NFR-MOB-04** | Browser Support | Latest 2 versions of Chrome (Android/Desktop), Safari (iOS/macOS), Edge, and Firefox |

---

## 9. Data Consistency & Integrity

| ID | Requirement | Target |
| :--- | :--- | :--- |
| **NFR-DAT-01** | Referential Integrity | Foreign keys, `NOT NULL`, `UNIQUE`, and `CHECK` constraints enforced at PostgreSQL level (e.g., unique slug, valid status enums, non-negative quantities) |
| **NFR-DAT-02** | Timestamps | All timestamps stored in **UTC** (`timestamptz`) in Postgres; displayed in **IST (`Asia/Kolkata`)** in the UI with explicit label |
| **NFR-DAT-03** | Stock Publication Atomicity | Stock snapshot publication executes in a single DB transaction so visitors never see half-updated lists |
| **NFR-DAT-04** | Audit Immutability | Audit log table allows `INSERT` (server-side) and `SELECT` (authorized roles) only — **no `UPDATE` or `DELETE`** via application roles |
