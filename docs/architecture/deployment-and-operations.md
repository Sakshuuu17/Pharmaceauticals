# Deployment & Operations — PharmaSite

**Document Status:** Corrected — Phase 1.6 Approved Architecture Corrections (v1.1)  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.1  

> **No Configuration or Deployment Performed:** Nothing has been deployed, configured, or pushed. Official resources: GitHub `https://github.com/Sakshuuu17/Pharmaceauticals.git` | Supabase `https://flqlisjpwtfgykqnffrf.supabase.co`.

---

## 1. Environments

| Environment | Purpose | Hosting | Database | Data Allowed |
| :--- | :--- | :--- | :--- | :--- |
| **Local Development** | Feature coding & unit/RLS tests | `localhost:3000` | Local Supabase CLI container (or dedicated dev branch) | **Fictional/seed data only** |
| **Preview / Staging** | PR review, QA, UAT | Vercel Preview Deployments | Dedicated staging Supabase project/branch *(never prod!)* | **Fictional/test data only** |
| **Production** | Live public platform | **Vercel Pro** *(pending budget approval)* | **Supabase Pro** (`flqlisjpwtfgykqnffrf`, pending upgrade approval) | Verified real pharmacy data (clearly separated from demo records) |

---

## 2. Environment Variables (Names Only — Zero Secrets)

| Variable | Visibility | Purpose |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_SITE_URL` | Public | Canonical URL for QR codes, sitemap, and auth redirects |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL (`https://flqlisjpwtfgykqnffrf.supabase.co` in prod) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Publishable/anon client key (bounded strictly by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-Only** | Privileged server jobs/admin actions (never expose to browser!) |
| `RESEND_API_KEY` *(or SMTP creds)* | **Server-Only** | Transactional email (verification, password reset, approvals, alerts) |
| `SENTRY_DSN` *(optional)* | Server/Public | Error tracking (scrub PII before sending!) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` *(or Vercel WAF)* | **Server-Only** | **Required for prod rate limiting (`AUD-SEC-02`)** — in-memory limiters do not work on serverless *(not yet provisioned/purchased)* |

---

## 3. GitHub & CI/CD Workflow (Design Only — Not Initialized)
1. **Safe Initial Connection (Future Approved Step):** Clone `https://github.com/Sakshuuu17/Pharmaceauticals.git` into a temporary folder, inspect existing commits/branches, copy `docs/` onto a branch (`docs/discovery-and-architecture`), review diff, commit, and merge via PR. Never force-push over remote history.
2. **Branch Strategy:** `main` (protected — requires PR + passing CI; auto-deploys to Production) and short-lived feature branches (`feat/...`, `fix/...`, `docs/...` → Preview deploys).
3. **CI Checks (GitHub Actions):**
   - `lint` (ESLint)
   - `typecheck` (`tsc --noEmit`)
   - `build` (`next build`)
   - Unit & validation tests + automated cross-tenant RLS test suite
   - Secret scanning & dependency vulnerability check (`npm audit`)

---

## 4. Database Migration Strategy
- **Versioned SQL Only:** All schema, index, function, trigger, and RLS changes live in `supabase/migrations/<timestamp>_<name>.sql` (created starting Phase 2+).
- **No Unreviewed Prod Edits:** Never make ad-hoc table/policy edits directly in the production Supabase console.
- **Backward-Compatible Deploys:** Prefer additive migrations (add column → deploy app → backfill → tighten constraint) to enable zero-downtime rollbacks.

---

## 5. Monitoring, Logging & Error Tracking
- **Uptime Monitoring:** Poll public homepage + a lightweight health endpoint (`/api/health` — returning non-sensitive `ok` only) every **5 minutes** with alerts to ops email/phone.
- **Performance:** Vercel Web Vitals (track p75 LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1).
- **Error Tracking:** Structured JSON server logs + optional Sentry (strictly scrub emails, phones, tokens, licence numbers, and UPPC numbers before emitting).
- **Usage & Billing Alerts:** Configure **Vercel Spend Management** alerts and Supabase quota alerts (DB disk, Storage GB, egress GB) at 70% / 90% thresholds.

---

## 6. Rollback & Incident Response
- **Application Rollback:** One-click instant rollback to previous Vercel Production deployment.
- **Database Rollback:** Prefer forward-fix migration; catastrophic corruption restored from latest Supabase Pro daily backup (**RTO ≤ 4 h**).
- **Incident Severity Levels:**
  - **SEV-1 (Data Leak / Outage / Compromised Super Admin):** Immediate key/session rotation, suspend affected route/account, preserve audit logs, execute remediation, document root cause & notify client (assess DPDP breach-notification obligation with legal counsel).
  - **SEV-2 (Broken Publish / Auth Degradation):** Roll back latest deploy; alert stakeholders.
  - **SEV-3 (Minor UI / Non-Critical Bug):** Fix via standard PR cycle.

---

## 7. Operational Responsibilities *(To Be Formalized via SLA — `OQ-13`)*
- **Client / Association:** Hosting bill ownership (Vercel Pro, Supabase Pro, domain, email), verification team staffing (`OQ-08`), legal counsel reviews, pharmacy onboarding outreach.
- **VinayakAI (During Active Contract):** Software maintenance, monthly security dependency updates, quarterly restore drills, SEV-1/2 technical response per agreed SLA.
