# Local Database Setup & Test Execution — PharmaSite (Phase 2B.1)

**Agency:** VinayakAI  
**Date:** December 24, 2026  

---

## 1. Prerequisites (For Live Local PostgreSQL Execution)
- **Supabase CLI** (`/opt/homebrew/bin/supabase` installed)
- **Docker Desktop / OrbStack** *(currently NOT installed/running in this environment — required by `supabase start`)*
- Optional: `psql` (`postgresql`) for direct SQL test execution

## 2. Running Local Migrations & Tests (Once Docker Is Available)
```bash
# 1. Start local Supabase stack (never connects to production flqlisjpwtfgykqnffrf)
supabase start

# 2. Apply all 10 migrations + fictional seed data cleanly
supabase db reset

# 3. Run pgTAP RLS, privilege, composite-FK, rollback, and DB Storage RLS tests (33 assertions)
supabase test db

# 4. Run multi-connection concurrent stock publication test (requires local keys from `supabase status`)
# Note: Uses disposable fictional pharmacy per run and preserves audit_logs retention; run `supabase db reset` afterward to wipe local test state.
LOCAL_SUPABASE_ANON_KEY=<local-anon-key> LOCAL_SUPABASE_SERVICE_ROLE_KEY=<local-service-role-key> node scripts/test-stock-concurrency.mjs
```

## 3. Running Static Structural & Security Validation (Works Without Docker)
```bash
node scripts/validate-migrations.mjs
```
Validates all 10 migration files, 20/20 `ENABLE ROW LEVEL SECURITY` statements, composite FKs, partial unique snapshot index, column-level `UPDATE` restrictions (`AUD-2B-01`), zero `anon` base-table `SELECT` (`AUD-2B-02`), zero `anon` `INSERT` on complaints/privacy (`AUD-2B-05`), and zero client write policies on `public_media` (`AUD-2B-07`).
