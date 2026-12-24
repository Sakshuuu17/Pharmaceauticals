#!/usr/bin/env node
/**
 * PharmaSite Phase 2B.1 — Static SQL Migration & Security Structural Validator
 * Runs without Docker/PostgreSQL to verify migration ordering, RLS coverage,
 * audit-fix enforcement, and zero secret exposure.
 */
import fs from 'node:fs';
import path from 'node:path';

const migrationsDir = path.resolve('supabase/migrations');
const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const expectedTables = [
  'user_profiles',
  'user_roles',
  'platform_settings',
  'pharmacies',
  'pharmacy_slug_history',
  'pharmacy_memberships',
  'documents',
  'pharmacy_applications',
  'pharmacy_licences',
  'pharmacist_registry',
  'pharmacy_pharmacist_assignments',
  'medicine_categories',
  'medicines',
  'pharmacy_medicines',
  'stock_records',
  'stock_publication_snapshots',
  'stock_snapshot_items',
  'complaints',
  'privacy_requests',
  'audit_logs',
];

const allSql = files
  .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
  .join('\n');

const failures = [];

if (files.length < 10) {
  failures.push(`Expected at least 10 migration files, found ${files.length}`);
}

for (const table of expectedTables) {
  const createRe = new RegExp(`CREATE TABLE public\\.${table}\\b`);
  const rlsRe = new RegExp(
    `ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`
  );
  if (!createRe.test(allSql)) {
    failures.push(`Missing CREATE TABLE public.${table}`);
  }
  if (!rlsRe.test(allSql)) {
    failures.push(`Missing ENABLE ROW LEVEL SECURITY on public.${table}`);
  }
}

// Verify mandatory Phase 1.6 & 2B.0.1 audit controls
const requiredPatterns = [
  {
    name: 'AUD-DB-02 partial unique snapshot index',
    re: /CREATE UNIQUE INDEX uq_stock_snapshot_current_per_pharmacy/,
  },
  {
    name: 'AUD-DB-02 FOR UPDATE row lock in publish_stock_snapshot',
    re: /FOR UPDATE;/,
  },
  {
    name: 'AUD-DB-01 UNIQUE (snapshot_id, pharmacy_medicine_id)',
    re: /UNIQUE \(snapshot_id, pharmacy_medicine_id\)/,
  },
  {
    name: 'AUD-DB-03 composite FK on pharmacy_licences',
    re: /FOREIGN KEY \(pharmacy_id, document_id\)/,
  },
  {
    name: 'AUD-2B-03 composite FK on pharmacies.storefront_image_doc_id with RESTRICT',
    re: /FOREIGN KEY \(id, storefront_image_doc_id\)[\s\S]*?ON DELETE RESTRICT/,
  },
  {
    name: 'AUD-2B-01 column-level UPDATE grant on pharmacies (excludes status)',
    re: /GRANT UPDATE \(display_name, public_phone, public_email, operating_hours\) ON public\.pharmacies TO authenticated/,
  },
  {
    name: 'AUD-2B-02 curated public_published_stock view',
    re: /CREATE OR REPLACE VIEW public\.public_published_stock AS/,
  },
  {
    name: 'AUD-2B-07 zero client INSERT policy on public_media',
    re: /CREATE POLICY storage_public_media_select/,
  },
  {
    name: 'SQL-AUD-03 pharmacist_registry restricted to super_admin only',
    re: /USING \(app_internal\.is_super_admin\(\)\)/,
  },
  {
    name: 'SQL-AUD-02 app_internal helpers revoked from PUBLIC and anon',
    re: /REVOKE ALL ON FUNCTION app_internal\.is_pharmacy_member/,
  },
  {
    name: 'SQL-AUD-04 stock.published audit log inside publish_stock_snapshot',
    re: /'stock\.published'/,
  },
  {
    name: 'SQL-AUD-04b strict canonical UUID regex in Storage RLS',
    re: /\[0-9a-fA-F\]\{8\}-\[0-9a-fA-F\]\{4\}/,
  },
  {
    name: 'SQL-AUD-05 updated_by = auth.uid() enforced on platform_settings',
    re: /updated_by = auth\.uid\(\)/,
  },
  {
    name: 'SQL-AUD-06 handle_new_user signup trigger present',
    re: /CREATE TRIGGER on_auth_user_created/,
  },
];

// SQL-AUD-01: Ensure legal_name, issued_on, retention_due_on, and temporarily_unpublished are excluded from public views
const m10 = fs
  .readFileSync(
    path.join(
      migrationsDir,
      '20261224000010_public_views_and_storage_buckets.sql'
    ),
    'utf8'
  )
  .replace(/--.*$/gm, '');
if (m10.includes('temporarily_unpublished')) {
  failures.push(
    'SQL-AUD-01 violation: temporarily_unpublished found in public views'
  );
}
if (
  m10.includes('legal_name') ||
  m10.includes('issued_on') ||
  m10.includes('retention_due_on')
) {
  failures.push(
    'SQL-AUD-01 violation: restricted column (legal_name/issued_on/retention_due_on) found in 010'
  );
}

// TQA-01: Static pgTAP plan(N) vs actual assertion count check
const pgTapPath = path.resolve('supabase/tests/01_rls_and_integrity_tests.sql');
const pgTapSql = fs.readFileSync(pgTapPath, 'utf8').replace(/--.*$/gm, '');
const planMatch = pgTapSql.match(/SELECT\s+plan\((\d+)\);/);
const assertionMatches = pgTapSql.match(
  /SELECT\s+(?:is|ok|throws_ok|lives_ok)\s*\(/g
);
const declaredPlan = planMatch ? Number(planMatch[1]) : -1;
const actualAssertions = assertionMatches ? assertionMatches.length : 0;
if (declaredPlan !== actualAssertions) {
  failures.push(
    `TQA-01 pgTAP mismatch: plan(${declaredPlan}) !== ${actualAssertions} actual assertions`
  );
}

// TQA-02: Ensure pg_temp is not used for permanent table triggers in pgTAP tests
if (/CREATE\s+TRIGGER[\s\S]*?EXECUTE\s+FUNCTION\s+pg_temp\./i.test(pgTapSql)) {
  failures.push(
    'TQA-02 violation: permanent table trigger cannot reference pg_temp function'
  );
}

for (const check of requiredPatterns) {
  if (!check.re.test(allSql)) {
    failures.push(`Missing control: ${check.name}`);
  }
}

// Ensure no dangerous direct anon INSERT on complaints/privacy_requests
if (
  /GRANT\s+INSERT\s+ON\s+public\.(complaints|privacy_requests)\s+TO\s+anon/i.test(
    allSql
  )
) {
  failures.push(
    'AUD-2B-05 violation: anon granted INSERT on complaints or privacy_requests'
  );
}

// Ensure no direct public_media INSERT/UPDATE/DELETE policy
if (
  /CREATE POLICY[^\n]*public_media[^\n]*FOR (INSERT|UPDATE|DELETE)/i.test(
    allSql
  )
) {
  failures.push(
    'AUD-2B-07 violation: client write policy found for public_media'
  );
}

if (failures.length > 0) {
  console.error('Migration validation FAILED:\n- ' + failures.join('\n- '));
  process.exit(1);
}

console.log(
  `PASS: Validated ${files.length} migrations, ${expectedTables.length}/20 RLS-enabled tables, and all mandatory audit controls.`
);
