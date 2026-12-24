#!/usr/bin/env node
/**
 * PharmaSite Phase 2B.3 — Local Supabase Storage HTTP API Security Tests
 *
 * Tests all 6 HTTP API checks from docs/database/storage-security-test-plan.md Sec. 3
 * against a LOCAL Supabase stack ONLY (never connects to production).
 */
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const LOCAL_URL = process.env.LOCAL_SUPABASE_URL ?? 'http://127.0.0.1:55321';
const ANON_KEY = process.env.LOCAL_SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;

if (!LOCAL_URL.includes('127.0.0.1') && !LOCAL_URL.includes('localhost')) {
  console.error(
    'SAFETY ABORT: Storage API test only runs against local Supabase.'
  );
  process.exit(1);
}

if (!ANON_KEY || !SERVICE_ROLE_KEY) {
  console.error(
    'SKIPPED / NOT EXECUTED: Provide LOCAL_SUPABASE_ANON_KEY and LOCAL_SUPABASE_SERVICE_ROLE_KEY.'
  );
  process.exit(2);
}

const admin = createClient(LOCAL_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function run() {
  const runId = Date.now();
  const emailA = `storage-a-${runId}@demo.invalid`;
  const emailB = `storage-b-${runId}@demo.invalid`;
  const password = 'LocalTestPassword!2026';

  let uidA = null;
  let uidB = null;
  let pharmA = null;
  let pharmB = null;
  let uploadedPath = null;
  let testError = null;

  try {
    const [uA, uB] = await Promise.all([
      admin.auth.admin.createUser({
        email: emailA,
        password,
        email_confirm: true,
      }),
      admin.auth.admin.createUser({
        email: emailB,
        password,
        email_confirm: true,
      }),
    ]);
    assert.ok(uA.data.user && uB.data.user, 'Failed to create test users');
    uidA = uA.data.user.id;
    uidB = uB.data.user.id;

    const [pA, pB] = await Promise.all([
      admin
        .from('pharmacies')
        .insert({
          slug: `demo-stor-a-${runId}`,
          legal_name: 'Demo Storage A [FICTIONAL]',
          display_name: 'Demo Storage A [FICTIONAL]',
          pharmacy_type: 'retail',
          status: 'approved_active',
          address_line: '1 Demo Rd',
          district: 'Lucknow',
          city: 'Lucknow',
          pincode: '226001',
        })
        .select('id')
        .single(),
      admin
        .from('pharmacies')
        .insert({
          slug: `demo-stor-b-${runId}`,
          legal_name: 'Demo Storage B [FICTIONAL]',
          display_name: 'Demo Storage B [FICTIONAL]',
          pharmacy_type: 'retail',
          status: 'approved_active',
          address_line: '2 Demo Rd',
          district: 'Lucknow',
          city: 'Lucknow',
          pincode: '226001',
        })
        .select('id')
        .single(),
    ]);
    assert.ok(pA.data && pB.data, 'Failed to create test pharmacies');
    pharmA = pA.data.id;
    pharmB = pB.data.id;

    await admin.from('pharmacy_memberships').insert([
      { pharmacy_id: pharmA, user_id: uidA, member_role: 'owner' },
      { pharmacy_id: pharmB, user_id: uidB, member_role: 'owner' },
    ]);

    const clientA = createClient(LOCAL_URL, ANON_KEY);
    const clientB = createClient(LOCAL_URL, ANON_KEY);
    const loginA = await clientA.auth.signInWithPassword({
      email: emailA,
      password,
    });
    const loginB = await clientB.auth.signInWithPassword({
      email: emailB,
      password,
    });
    assert.ok(!loginA.error && loginA.data.session, 'Client A login failed');
    assert.ok(!loginB.error && loginB.data.session, 'Client B login failed');

    // 1. Authorized private_docs upload (< 5 MB PDF)
    const samplePdf = new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34,
    ]); // %PDF-1.4
    uploadedPath = `${pharmA}/licence_scan/test-${runId}.pdf`;
    const upRes = await clientA.storage
      .from('private_docs')
      .upload(uploadedPath, samplePdf, { contentType: 'application/pdf' });
    assert.ifError(upRes.error);
    console.log('CHECK 1 PASS: Authorized private_docs upload succeeded.');

    // 2. Authorized private_docs download
    const dlRes = await clientA.storage
      .from('private_docs')
      .download(uploadedPath);
    assert.ifError(dlRes.error);
    assert.equal(
      (await dlRes.data.arrayBuffer()).byteLength,
      samplePdf.byteLength
    );
    console.log('CHECK 2 PASS: Authorized private_docs download succeeded.');

    // 3. Cross-tenant private_docs denial (upload into A's prefix & download A's file as B)
    const crossUp = await clientB.storage
      .from('private_docs')
      .upload(`${pharmA}/licence_scan/evil-${runId}.pdf`, samplePdf, {
        contentType: 'application/pdf',
      });
    assert.ok(crossUp.error, 'Cross-tenant upload must be rejected');

    const crossDl = await clientB.storage
      .from('private_docs')
      .download(uploadedPath);
    assert.ok(crossDl.error, 'Cross-tenant download must be rejected');

    // Also verify direct client upload to public_media is blocked (AUD-2B-07)
    const pubUp = await clientA.storage
      .from('public_media')
      .upload(
        `${pharmA}/photo-${runId}.png`,
        new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
        {
          contentType: 'image/png',
        }
      );
    assert.ok(
      pubUp.error,
      'Direct client upload to public_media must be rejected'
    );
    const pubDl = await clientA.storage
      .from('public_media')
      .download(`${pharmA}/nonexistent.png`);
    assert.ok(
      pubDl.error,
      'Direct client download from private public_media must be rejected'
    );
    console.log(
      'CHECK 3 PASS: Cross-tenant upload/download & public_media direct access rejected.'
    );

    // 4. MIME restriction (SVG/HTML blocked)
    const mimeRes = await clientA.storage
      .from('private_docs')
      .upload(
        `${pharmA}/licence_scan/xss-${runId}.svg`,
        '<svg onload="alert(1)"/>',
        {
          contentType: 'image/svg+xml',
        }
      );
    assert.ok(mimeRes.error, 'SVG MIME type must be rejected');
    console.log('CHECK 4 PASS: Disallowed MIME type (image/svg+xml) rejected.');

    // 5. File-size restriction (> 5 MB rejected)
    const oversized = new Uint8Array(5 * 1024 * 1024 + 1024);
    const sizeRes = await clientA.storage
      .from('private_docs')
      .upload(`${pharmA}/licence_scan/big-${runId}.pdf`, oversized, {
        contentType: 'application/pdf',
      });
    assert.ok(sizeRes.error, 'Oversized (>5 MB) upload must be rejected');
    console.log('CHECK 5 PASS: Oversized (>5 MB) upload rejected.');

    // 6. Signed URL authorization & expiry + anonymous public-URL denial
    const signedShort = await clientA.storage
      .from('private_docs')
      .createSignedUrl(uploadedPath, 1);
    assert.ifError(signedShort.error);

    const immediateFetch = await fetch(signedShort.data.signedUrl);
    assert.equal(
      immediateFetch.status,
      200,
      'Signed URL should work before expiry'
    );

    await new Promise((r) => setTimeout(r, 2200));
    const expiredFetch = await fetch(signedShort.data.signedUrl);
    assert.ok(
      [400, 403].includes(expiredFetch.status),
      `Expired signed URL must be rejected with 400 or 403, got ${expiredFetch.status}`
    );

    const anonPublicUrl = `${LOCAL_URL}/storage/v1/object/public/private_docs/${uploadedPath}`;
    const anonFetch = await fetch(anonPublicUrl);
    assert.ok(
      [400, 403, 404].includes(anonFetch.status),
      `Anonymous public URL to private_docs must be rejected with 400, 403, or 404, got ${anonFetch.status}`
    );
    console.log(
      'CHECK 6 PASS: Signed URL works before expiry, fails after expiry, anon public URL denied.'
    );
  } catch (err) {
    testError = err;
  } finally {
    try {
      if (uploadedPath) {
        await admin.storage.from('private_docs').remove([uploadedPath]);
      }
      if (pharmA) {
        await admin
          .from('pharmacy_memberships')
          .delete()
          .eq('pharmacy_id', pharmA);
      }
      if (pharmB) {
        await admin
          .from('pharmacy_memberships')
          .delete()
          .eq('pharmacy_id', pharmB);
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
