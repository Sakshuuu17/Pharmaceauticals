import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const LOCAL_SUPABASE_URL =
  process.env.LOCAL_SUPABASE_URL ?? 'http://127.0.0.1:55321';
const LOCAL_SERVICE_ROLE_KEY = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const APP_BASE_URL = process.env.TEST_APP_BASE_URL ?? 'http://127.0.0.1:3098';
const CONFIGURED_SLUG =
  process.env.TEST_CLIENT_PHARMACY_SLUG ?? 'storefront-test-pharmacy';

if (!LOCAL_SERVICE_ROLE_KEY) {
  console.error('Missing LOCAL_SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const admin = createClient(LOCAL_SUPABASE_URL, LOCAL_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const createdPharmacyIds = [];
const createdUserIds = [];
let originalClientSlugValue;
let hasOriginalClientSlug = false;

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

function runLocalPsql(sql) {
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      'supabase_db_pharmasite-local',
      'psql',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-tAc',
      sql,
    ],
    { encoding: 'utf8' }
  ).trim();
}

test.before(async () => {
  const { data, error } = await admin
    .from('platform_settings')
    .select('value')
    .eq('key', 'client_pharmacy_slug')
    .single();
  assert.equal(
    error,
    null,
    `Failed to snapshot client_pharmacy_slug: ${error?.message}`
  );
  originalClientSlugValue = data.value;
  hasOriginalClientSlug = true;
});

test.after(async () => {
  let restoreError = null;
  if (hasOriginalClientSlug) {
    if (originalClientSlugValue === null) {
      try {
        runLocalPsql(
          "UPDATE public.platform_settings SET value = 'null'::jsonb WHERE key = 'client_pharmacy_slug';"
        );
      } catch (err) {
        restoreError = err;
      }
    } else {
      const { error } = await admin
        .from('platform_settings')
        .update({ value: originalClientSlugValue })
        .eq('key', 'client_pharmacy_slug');
      restoreError = error;
    }
  }

  for (const id of createdPharmacyIds) {
    await admin
      .from('pharmacies')
      .update({ storefront_image_doc_id: null })
      .eq('id', id);
    const { data: docs } = await admin
      .from('documents')
      .select('id, bucket, object_path')
      .eq('pharmacy_id', id);
    for (const d of docs ?? []) {
      await admin.storage.from(d.bucket).remove([d.object_path]);
    }
    await admin.from('documents').delete().eq('pharmacy_id', id);
    await admin.from('pharmacies').delete().eq('id', id);
  }
  for (const userId of createdUserIds) {
    await admin.from('user_profiles').delete().eq('id', userId);
    await admin.auth.admin.deleteUser(userId);
  }
  assert.equal(
    restoreError,
    null,
    `Failed to restore client_pharmacy_slug: ${restoreError?.message}`
  );
});

test('Phase 2F.1.2.5.3: Single-pharmacy storefront integration (RPC, mismatch, statuses, image delivery/revocation, query rejection, rate limit)', async () => {
  const { data: uploaderData, error: uploaderErr } =
    await admin.auth.admin.createUser({
      email: `sf-uploader-${suffix}@pharmasite.local`,
      password: 'StrongPassword#2026!',
      email_confirm: true,
      user_metadata: { full_name: 'Storefront Test Uploader' },
    });
  assert.equal(uploaderErr, null);
  createdUserIds.push(uploaderData.user.id);

  // Create configured pharmacy + an unrelated second pharmacy to verify zero cross-tenant leakage
  const { data: inserted, error: insErr } = await admin
    .from('pharmacies')
    .insert([
      {
        slug: CONFIGURED_SLUG,
        legal_name: `Secret Legal Configured ${suffix}`,
        display_name: `Configured Store ${suffix}`,
        pharmacy_type: 'retail',
        status: 'approved_active',
        address_line: 'Shop 12, Test Market',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226010',
        public_phone: '0000000000',
        public_email: 'demo@example.invalid',
        operating_hours: { daily: '9 AM–9 PM' },
        description: 'Configured single-pharmacy storefront.',
      },
      {
        slug: `other-tenant-${suffix}`,
        legal_name: `Secret Legal Other ${suffix}`,
        display_name: `Other Tenant ${suffix}`,
        pharmacy_type: 'retail',
        status: 'approved_active',
        address_line: 'Other Address',
        district: 'Kanpur',
        city: 'Kanpur',
        pincode: '208001',
        operating_hours: {},
      },
    ])
    .select('id, slug');

  assert.equal(insErr, null);
  for (const row of inserted ?? []) {
    createdPharmacyIds.push(row.id);
  }
  const configuredPharmacy = inserted.find((r) => r.slug === CONFIGURED_SLUG);
  assert.ok(configuredPharmacy);

  // Promote an approved storefront image for the configured pharmacy
  const imagePath = `${configuredPharmacy.id}/storefront-${suffix}.png`;
  const { error: upErr } = await admin.storage
    .from('public_media')
    .upload(imagePath, VALID_PNG, { contentType: 'image/png', upsert: false });
  assert.equal(upErr, null);

  const { data: docRow, error: docErr } = await admin
    .from('documents')
    .insert({
      pharmacy_id: configuredPharmacy.id,
      bucket: 'public_media',
      object_path: imagePath,
      doc_category: 'storefront_image_approved',
      mime_type: 'image/png',
      size_bytes: VALID_PNG.length,
      uploaded_by: uploaderData.user.id,
      review_status: 'approved',
      scan_status: 'clean',
    })
    .select('id')
    .single();
  assert.equal(docErr, null);

  await admin
    .from('pharmacies')
    .update({ storefront_image_doc_id: docRow.id })
    .eq('id', configuredPharmacy.id);

  // 1. When DB platform_settings is unconfigured (non-string / null) -> 404 STOREFRONT_NOT_FOUND
  const { error: resetErr } = await admin
    .from('platform_settings')
    .update({ value: false })
    .eq('key', 'client_pharmacy_slug');
  assert.equal(resetErr, null);
  const resNull = await fetch(`${APP_BASE_URL}/api/v1/public/storefront`);
  assert.equal(resNull.status, 404);
  assert.equal((await resNull.json()).error?.code, 'STOREFRONT_NOT_FOUND');

  // 2. When DB points to a different slug than CLIENT_PHARMACY_SLUG -> 503 STOREFRONT_CONFIGURATION_MISMATCH
  await admin
    .from('platform_settings')
    .update({ value: `other-tenant-${suffix}` })
    .eq('key', 'client_pharmacy_slug');
  const resMismatch = await fetch(`${APP_BASE_URL}/api/v1/public/storefront`);
  assert.equal(resMismatch.status, 503);
  assert.equal(
    (await resMismatch.json()).error?.code,
    'STOREFRONT_CONFIGURATION_MISMATCH'
  );

  // 3. Configure matching slug -> 200 with allowlisted data, stock disabled, no private fields
  await admin
    .from('platform_settings')
    .update({ value: CONFIGURED_SLUG })
    .eq('key', 'client_pharmacy_slug');

  const res200 = await fetch(`${APP_BASE_URL}/api/v1/public/storefront`);
  assert.equal(res200.status, 200);
  assert.equal(
    res200.headers.get('cache-control'),
    'no-store, private, no-cache, max-age=0'
  );
  assert.ok(res200.headers.get('x-request-id'));
  const body = await res200.json();
  assert.equal(body.slug, CONFIGURED_SLUG);
  assert.equal(body.stockEnabled, false);
  assert.deepEqual(body.stock, []);
  assert.deepEqual(body.licences, []);
  assert.deepEqual(body.pharmacists, []);
  assert.equal(
    body.storefrontImageUrl,
    `/api/v1/public/documents/${docRow.id}`
  );
  assert.equal('id' in body, false);
  assert.equal('legalName' in body, false);
  assert.equal(JSON.stringify(body).includes('Secret Legal'), false);
  assert.equal(JSON.stringify(body).includes(`other-tenant-${suffix}`), false);

  // 4. Reject query parameters -> 400 UNSUPPORTED_FILTER, and reject unsupported HTTP methods -> 405
  const resQuery = await fetch(
    `${APP_BASE_URL}/api/v1/public/storefront?slug=other-tenant-${suffix}`
  );
  assert.equal(resQuery.status, 400);
  assert.equal((await resQuery.json()).error?.code, 'UNSUPPORTED_FILTER');

  const statQuery =
    "SELECT pg_stat_clear_snapshot(); SELECT (pg_stat_get_numscans('public.pharmacies'::regclass) + pg_stat_get_numscans('public.platform_settings'::regclass) + pg_stat_get_tuples_inserted('public.pharmacies'::regclass) + pg_stat_get_tuples_updated('public.pharmacies'::regclass) + pg_stat_get_tuples_deleted('public.pharmacies'::regclass) + pg_stat_get_tuples_updated('public.platform_settings'::regclass))::text;";
  const beforePostStats = runLocalPsql(statQuery).split('\n').pop();

  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const resMethod = await fetch(`${APP_BASE_URL}/api/v1/public/storefront`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: `other-tenant-${suffix}` }),
    });
    assert.equal(resMethod.status, 405, `Expected 405 for ${method}`);
    assert.equal(
      resMethod.headers.get('cache-control'),
      'no-store, private, no-cache, max-age=0'
    );
    assert.equal(resMethod.headers.get('pragma'), 'no-cache');
    assert.equal(resMethod.headers.get('expires'), '0');
    assert.equal(resMethod.headers.get('allow'), 'GET');
    assert.equal(resMethod.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(resMethod.headers.get('x-frame-options'), 'DENY');
    assert.ok(resMethod.headers.get('x-request-id'));
    const resMethodText = await resMethod.text();
    assert.equal(resMethodText.includes(CONFIGURED_SLUG), false);
    assert.equal(resMethodText.includes(`other-tenant-${suffix}`), false);
    const resMethodBody = JSON.parse(resMethodText);
    assert.deepEqual(Object.keys(resMethodBody), ['error']);
    assert.equal(resMethodBody.error?.code, 'METHOD_NOT_ALLOWED');
    assert.equal(typeof resMethodBody.error?.message, 'string');
  }

  const afterPostStats = runLocalPsql(statQuery).split('\n').pop();
  assert.equal(
    afterPostStats,
    beforePostStats,
    'Unsupported methods on /api/v1/public/storefront must not trigger any DB scan or mutation'
  );

  // Confirm GET still returns the configured single pharmacy after POST rejection
  const resAfterPost = await fetch(`${APP_BASE_URL}/api/v1/public/storefront`);
  assert.equal(resAfterPost.status, 200);
  assert.equal((await resAfterPost.json()).slug, CONFIGURED_SLUG);

  // 5. Controlled image delivery works before revocation, returns 404 after revocation
  const img200 = await fetch(`${APP_BASE_URL}${body.storefrontImageUrl}`);
  assert.equal(img200.status, 200);
  assert.equal(img200.headers.get('content-type'), 'image/png');

  await admin
    .from('pharmacies')
    .update({ storefront_image_doc_id: null })
    .eq('id', configuredPharmacy.id);
  await admin
    .from('documents')
    .update({ is_deleted: true, storage_deleted_at: new Date().toISOString() })
    .eq('id', docRow.id);
  await admin.storage.from('public_media').remove([imagePath]);

  const img404 = await fetch(`${APP_BASE_URL}${body.storefrontImageUrl}`);
  assert.equal(img404.status, 404);

  // 6. Suspended & permanently_closed -> 200 neutral redacted status; draft -> 404
  for (const redactedStatus of ['suspended', 'permanently_closed']) {
    await admin
      .from('pharmacies')
      .update({ status: redactedStatus })
      .eq('id', configuredPharmacy.id);
    const resRedacted = await fetch(`${APP_BASE_URL}/api/v1/public/storefront`);
    assert.equal(resRedacted.status, 200);
    assert.equal(
      resRedacted.headers.get('cache-control'),
      'no-store, private, no-cache, max-age=0'
    );
    const redactedBody = await resRedacted.json();
    assert.equal(redactedBody.slug, CONFIGURED_SLUG);
    assert.equal(redactedBody.status, redactedStatus);
    assert.equal(redactedBody.addressLine, null);
    assert.equal(redactedBody.district, null);
    assert.equal(redactedBody.city, null);
    assert.equal(redactedBody.pincode, null);
    assert.equal(redactedBody.publicPhone, null);
    assert.equal(redactedBody.publicEmail, null);
    assert.equal(redactedBody.operatingHours, null);
    assert.equal(redactedBody.description, null);
    assert.equal(redactedBody.storefrontImageUrl, null);
    assert.equal(redactedBody.lastStockPublishedAt, null);
    assert.deepEqual(redactedBody.licences, []);
    assert.deepEqual(redactedBody.pharmacists, []);
    assert.equal(redactedBody.stockEnabled, false);
    assert.deepEqual(redactedBody.stock, []);
    assert.equal(redactedBody.stockDisclaimer, null);
  }

  await admin
    .from('pharmacies')
    .update({ status: 'draft' })
    .eq('id', configuredPharmacy.id);
  const resDraft = await fetch(`${APP_BASE_URL}/api/v1/public/storefront`);
  assert.equal(resDraft.status, 404);

  // 7. Rate limit enforcement (120/min/IP -> 429)
  let hit429 = false;
  for (let i = 0; i < 125; i += 1) {
    const r = await fetch(`${APP_BASE_URL}/api/v1/public/storefront`);
    if (r.status === 429) {
      hit429 = true;
      assert.equal((await r.json()).error?.code, 'RATE_LIMITED');
      break;
    }
  }
  assert.equal(hit429, true, 'Expected 429 RATE_LIMITED after 120 req/min');
});
