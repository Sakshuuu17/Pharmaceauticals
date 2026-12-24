#!/usr/bin/env node
/**
 * PharmaSite Phase 2B.2.4 — Multi-Connection Stock Concurrency Test Harness (TQA-04)
 *
 * Uses two independent `@supabase/supabase-js` client sessions firing
 * `publish_stock_snapshot` concurrently via `Promise.all` against a LOCAL
 * Supabase stack ONLY.
 *
 * NOTE ON OVERLAP: `Promise.all` dispatches two concurrent HTTP requests on
 * independent PostgREST/PostgreSQL connections, but does not guarantee a
 * synchronized server-side lock barrier without an explicit DB sleep/latch.
 *
 * CLEANUP: Preserves audit_logs immutability (never deletes audit records).
 * Uses an isolated disposable fictional pharmacy per run; run `supabase db reset`
 * after local test suites to wipe local dev state cleanly.
 */
import { createClient } from '@supabase/supabase-js';

const LOCAL_URL = process.env.LOCAL_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const ANON_KEY = process.env.LOCAL_SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;

if (!LOCAL_URL.includes('127.0.0.1') && !LOCAL_URL.includes('localhost')) {
  console.error(
    'SAFETY ABORT: Concurrency test only runs against local Supabase.'
  );
  process.exit(1);
}

if (!ANON_KEY || !SERVICE_ROLE_KEY) {
  console.error(
    'SKIPPED / NOT EXECUTED: Provide LOCAL_SUPABASE_ANON_KEY and LOCAL_SUPABASE_SERVICE_ROLE_KEY from local `supabase status` after starting Docker.'
  );
  process.exit(2);
}

const admin = createClient(LOCAL_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function run() {
  const runId = Date.now();
  const emailA = `conc-owner-${runId}@demo.invalid`;
  const emailB = `conc-admin-${runId}@demo.invalid`;
  const password = 'LocalTestPassword!2026';

  let uidA = null;
  let uidB = null;
  let pharmacyId = null;
  let testError = null;

  try {
    const userA = await admin.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
    });
    if (userA.error || !userA.data.user) {
      throw new Error(`Failed creating test user A: ${userA.error?.message}`);
    }
    uidA = userA.data.user.id;

    const userB = await admin.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
    });
    if (userB.error || !userB.data.user) {
      throw new Error(`Failed creating test user B: ${userB.error?.message}`);
    }
    uidB = userB.data.user.id;

    const pharmRes = await admin
      .from('pharmacies')
      .insert({
        slug: `demo-conc-${runId}`,
        legal_name: 'Demo Concurrency Store [FICTIONAL]',
        display_name: 'Demo Concurrency Store [FICTIONAL]',
        pharmacy_type: 'retail',
        status: 'approved_active',
        address_line: '1 Concurrency Test Road (Fictional)',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226001',
      })
      .select('id')
      .single();

    if (pharmRes.error || !pharmRes.data) {
      throw new Error(
        `Failed creating disposable test pharmacy: ${pharmRes.error?.message}`
      );
    }
    pharmacyId = pharmRes.data.id;

    const memRes = await admin.from('pharmacy_memberships').insert([
      { pharmacy_id: pharmacyId, user_id: uidA, member_role: 'owner' },
      { pharmacy_id: pharmacyId, user_id: uidB, member_role: 'admin' },
    ]);
    if (memRes.error) {
      throw new Error(`Failed creating memberships: ${memRes.error.message}`);
    }

    const client1 = createClient(LOCAL_URL, ANON_KEY);
    const client2 = createClient(LOCAL_URL, ANON_KEY);

    const login1 = await client1.auth.signInWithPassword({
      email: emailA,
      password,
    });
    if (login1.error || !login1.data.session) {
      throw new Error(
        `Abort: client1 login failed (${login1.error?.message ?? 'no session'})`
      );
    }

    const login2 = await client2.auth.signInWithPassword({
      email: emailB,
      password,
    });
    if (login2.error || !login2.data.session) {
      throw new Error(
        `Abort: client2 login failed (${login2.error?.message ?? 'no session'})`
      );
    }

    const results = await Promise.all([
      client1.rpc('publish_stock_snapshot', { p_pharmacy_id: pharmacyId }),
      client2.rpc('publish_stock_snapshot', { p_pharmacy_id: pharmacyId }),
    ]);

    const succeeded = results.filter((r) => !r.error).length;
    if (succeeded < 1) {
      throw new Error(
        `Expected >=1 publish to succeed, got: ${JSON.stringify(results)}`
      );
    }

    const currentSnaps = await admin
      .from('stock_publication_snapshots')
      .select('id')
      .eq('pharmacy_id', pharmacyId)
      .eq('is_current', true);

    if (currentSnaps.error || currentSnaps.data.length !== 1) {
      throw new Error(
        `Invariant failed: expected 1 current snapshot, found ${currentSnaps.data?.length}`
      );
    }

    const auditRes = await admin
      .from('audit_logs')
      .select('id', { count: 'exact', head: true })
      .eq('pharmacy_id', pharmacyId)
      .eq('action', 'stock.published');

    if (auditRes.error || auditRes.count !== succeeded) {
      throw new Error(
        `Audit mismatch: ${succeeded} succeeded, audit count = ${auditRes.count}`
      );
    }

    console.log(
      `PASS: Concurrent publish (${succeeded}/2 succeeded), 1 current snapshot invariant held, audit count = ${auditRes.count}.`
    );
  } catch (err) {
    testError = err;
  } finally {
    // Cleanup non-audit operational fixtures only; preserve audit_logs retention.
    // Run `supabase db reset` locally to clear disposable test pharmacy/users.
    try {
      if (pharmacyId) {
        await admin
          .from('pharmacy_memberships')
          .delete()
          .eq('pharmacy_id', pharmacyId);
        await admin
          .from('stock_snapshot_items')
          .delete()
          .eq('pharmacy_id', pharmacyId);
      }
    } catch (cleanupErr) {
      console.error('Non-fatal cleanup warning:', cleanupErr);
    }
    if (testError) {
      throw testError;
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
