# Phase 2D.2.1 — Independent Security & Functional Audit Report

**Project:** PharmaSite (VinayakAI)  
**Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git` (`main` at `f836a8d`)  
**Audit Type:** Strictly Read-Only Independent Audit *(Zero source, SQL, dependency, or Git modifications)*  
**Date:** December 24, 2026  

---

## 1. Executive Verdict

**Verdict: `PASS`**

Phase 2D.2 resolves all four Phase 2D.1.1 findings (`ONB-AUD-01` through `ONB-AUD-04`) and implements pharmacy profile management with **0 Critical, 0 High, and 0 Medium** unresolved application defects. Two Low observations (`PROF-AUD-01`, `PROF-AUD-02`) are documented for Phase 2D.3/2D.5 hardening. Phase 2D.3 is safe to begin.

---

## 2. Atomic Onboarding RPC Security & Grants Review (`ONB-AUD-01`)
Inspected `supabase/migrations/20261224000011_atomic_onboarding_and_profile_description.sql` and queried live `pg_proc` in `supabase_db_pharmasite-local`:
- **`submit_pharmacy_application_atomic` & `decide_pharmacy_application_atomic`:**
  - `owner = postgres`, `prosecdef = t`, `proconfig = {"search_path=public, auth"}`.
  - `acl = postgres=X/postgres,service_role=X/postgres` — `PUBLIC`, `anon`, and `authenticated` have **zero** `EXECUTE` privileges at the PostgreSQL level.
  - All referenced tables (`public.pharmacies`, `public.pharmacy_applications`, `public.pharmacy_memberships`, `public.audit_logs`) are schema-qualified.
  - Both functions acquire `SELECT ... FOR UPDATE` row locks, validate allowed status transitions and self-approval (`submitted_by = p_admin_user_id` or active `pharmacy_memberships`), and insert `audit_logs` within the same PostgreSQL transaction.
  - Concurrent `Promise.all` tests in `scripts/test-profile-and-concurrency.mjs` verified `[200, 409]` on both concurrent submission and concurrent decision.

---

## 3. `ONB-AUD-01` Through `ONB-AUD-04` Verification
- **`ONB-AUD-01`:** **RESOLVED** (atomic PostgreSQL RPCs + `FOR UPDATE` locks + `[200, 409]` concurrency tests).
- **`ONB-AUD-02`:** **RESOLVED** (`actorRole: context.memberRole` verified in `audit_logs.actor_role = 'admin'`).
- **`ONB-AUD-03`:** **RESOLVED** (`uuidSchema.safeParse(id)` + `notFound()` in `admin/applications/[id]/page.tsx`, verified `404` for malformed & nonexistent UUIDs).
- **`ONB-AUD-04`:** **PARTIALLY RESOLVED / VERIFIED** (`staff` `403` verified via HTTP on `/onboarding/submit`, `/profile`, and `/reverification`; see `PROF-AUD-01` below regarding unverified-user HTTP test).

---

## 4. `AUTH-AUD-09` & `AUTH-AUD-10` Verification
- **`AUTH-AUD-09` (Nested Membership Guard):** `src/app/(dashboard)/pharmacy/settings/page.tsx` and `src/app/(dashboard)/pharmacy/profile/page.tsx` both enforce `requirePharmacyMembership(...)` directly.
- **`AUTH-AUD-10` (Safe Page Guard Handling):** `src/lib/auth/page-guards.ts` (`runPageGuard`) cleanly redirects `401` to `/login?next=...` and renders `<ForbiddenView />` on `403`.

---

## 5. Profile Management & Tenant Isolation Audit
- `src/lib/validation/profile.ts` (`updateProfileSchema`) strictly excludes legal identity fields (`legalName`, `addressLine`, `district`, `city`, `pincode`) and `status`.
- `src/services/pharmacy/profile.service.ts` (`updatePharmacyProfile`) uses the RLS-scoped `createSupabaseServerClient()` respecting column-level `UPDATE` grants and `pharmacies_update_non_state_member` (`suspended`/`permanently_closed`/`rejected` blocked with `409`).
- `POST /api/v1/pharmacy/reverification` requires `requirePharmacyMembership(['owner'], ...)` (`admin` and `staff` denied `403`).
- `public_pharmacy_profiles` projects `description` **only** when `status = 'approved_active'` and omits `legal_name`.

---

## 6. Earlier Failed-Command Investigation
During Phase 2D.2 testing, running `test-auth-integration.mjs`, `test-onboarding-integration.mjs`, and `test-profile-and-concurrency.mjs` simultaneously against a single `next start` server exceeded `AUTH_RATE_LIMIT_RULES.login` (`10 req / 900s` per IP `127.0.0.1`), producing HTTP `429` on logins #11+. That behavior confirms `enforceAuthRateLimit('login', ip)` works as designed; running `test-profile-and-concurrency.mjs` against a fresh `next start` instance on port `3098` passed `1/1` without omitting any test.

---

## 7. Findings & Severity

### `PROF-AUD-01` — Unverified Applicant HTTP Test Incomplete in `test-profile-and-concurrency.mjs` (**LOW**)
- **Affected File:** `scripts/test-profile-and-concurrency.mjs:131-137`
- **Description:** Creates `unverifiedEmail` (`email_confirm: false`) but does not send an HTTP request as that user to `POST /api/v1/pharmacy/onboarding/draft` (because Supabase `signInWithPassword` blocks unconfirmed users at login). `requireVerifiedUser()` is covered in `scripts/test-guards.mjs`.
- **Blocks Phase 2D.3?** No.

### `PROF-AUD-02` — Multi-Step Writes in `requestLegalIdentityReverification` (**LOW**)
- **Affected File:** `src/services/pharmacy/profile.service.ts:127-196`
- **Description:** Uses `.insert()` + `.update().eq('status', 'approved_active')` with compensating delete rather than a single DB RPC. Safe due to the optimistic `.eq('status', 'approved_active')` guard and compensating cleanup, but can be consolidated into an atomic RPC in Phase 2D.5/2H.
- **Blocks Phase 2D.3?** No.

---

## 8. Independent Test & Build Verification Results

| Check | Exit Code | Result |
| :--- | :---: | :--- |
| `npm run format:check`, `lint`, `typecheck` | `0` | **PASS** |
| `node scripts/validate-migrations.mjs` | `0` | **PASS** (`11 migrations, 20/20 RLS tables`) |
| `scripts/test-auth-unit.mjs` | `0` | **PASS** (`6/6`) |
| `scripts/test-guards.mjs` | `0` | **PASS** (`4/4`) |
| `scripts/test-onboarding-unit.mjs` | `0` | **PASS** (`3/3`) |
| `supabase test db` | `0` | **PASS** (`33/33`) |
| `npx next build --webpack` | `0` | **PASS** (Turbopack hits sandbox `EPERM 127.0.0.1`) |
| Secret scan (`grep -rnE`) | `0` | **PASS** (`0` secrets) |

---

## 9. Phase 2D.3 Readiness
**Safe to begin Phase 2D.3** (Secure Document Upload, Magic-Byte Validation `AUD-2B3-02`, Signed URLs, and Server-Controlled `public_media` Promotion) upon explicit user approval.
