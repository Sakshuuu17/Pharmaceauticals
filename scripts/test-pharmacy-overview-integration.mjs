import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const LOCAL_SUPABASE_URL =
  process.env.LOCAL_SUPABASE_URL ?? 'http://127.0.0.1:55321';
const LOCAL_ANON_KEY = process.env.LOCAL_SUPABASE_ANON_KEY;
const LOCAL_SERVICE_ROLE_KEY = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const APP_BASE_URL = process.env.TEST_APP_BASE_URL ?? 'http://127.0.0.1:3099';

if (!LOCAL_SERVICE_ROLE_KEY || !LOCAL_ANON_KEY) {
  console.error(
    'Missing LOCAL_SUPABASE_ANON_KEY or LOCAL_SUPABASE_SERVICE_ROLE_KEY.'
  );
  process.exit(1);
}

if (!LOCAL_SUPABASE_URL.startsWith('http://127.0.0.1:')) {
  console.error(
    `Refusing to run against non-local Supabase URL: ${LOCAL_SUPABASE_URL}`
  );
  process.exit(1);
}

const admin = createClient(LOCAL_SUPABASE_URL, LOCAL_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const password = 'StrongPassword#2026!';
const multiUserEmail = `ovw-multi-${suffix}@pharmasite.local`;
const singleUserEmail = `ovw-single-${suffix}@pharmasite.local`;
const zeroUserEmail = `ovw-zero-${suffix}@pharmasite.local`;
const disabledUserEmail = `ovw-dis-${suffix}@pharmasite.local`;

const createdUserIds = [];
const createdPharmacyIds = [];

function extractCookieHeader(setCookieHeaders) {
  const jar = new Map();
  for (const header of setCookieHeaders) {
    const [pair] = header.split(';');
    const eqIdx = pair.indexOf('=');
    if (eqIdx > 0) {
      const name = pair.slice(0, eqIdx).trim();
      const val = pair.slice(eqIdx + 1).trim();
      if (val === '' || header.toLowerCase().includes('max-age=0')) {
        jar.delete(name);
      } else {
        jar.set(name, val);
      }
    }
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function loginCookie(email) {
  const res = await fetch(`${APP_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Expected login 200 for ${email}`);
  return extractCookieHeader(res.headers.getSetCookie());
}

test.after(async () => {
  if (createdPharmacyIds.length > 0) {
    await admin
      .from('pharmacy_applications')
      .delete()
      .in('pharmacy_id', createdPharmacyIds);
    await admin
      .from('pharmacy_memberships')
      .delete()
      .in('pharmacy_id', createdPharmacyIds);
    await admin.from('pharmacies').delete().in('id', createdPharmacyIds);
  }
  for (const uid of createdUserIds) {
    await admin.from('user_profiles').delete().eq('id', uid);
    await admin.auth.admin.deleteUser(uid);
  }
});

test('Phase 2F.3.2: GET /api/v1/pharmacy/overview & /applications security, isolation, pagination, and rate limit', async () => {
  // 1. Unauthenticated -> 401 + no-store + X-Request-Id
  for (const path of [
    '/api/v1/pharmacy/overview',
    '/api/v1/pharmacy/applications',
  ]) {
    const res = await fetch(`${APP_BASE_URL}${path}`);
    assert.equal(res.status, 401);
    assert.equal(
      res.headers.get('cache-control'),
      'no-store, private, no-cache, max-age=0'
    );
    assert.ok(res.headers.get('x-request-id'));
    const body = await res.json();
    assert.equal(body.error?.code, 'UNAUTHENTICATED');

    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const mRes = await fetch(`${APP_BASE_URL}${path}`, { method });
      assert.equal(mRes.status, 405);
      assert.equal(mRes.headers.get('allow'), 'GET');
      assert.ok(mRes.headers.get('x-request-id'));
    }
  }

  const createUser = async (email, fullName) => {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    assert.equal(error, null);
    createdUserIds.push(data.user.id);
    return data.user.id;
  };

  const multiUserId = await createUser(multiUserEmail, 'Multi Owner');
  const singleUserId = await createUser(singleUserEmail, 'Single Owner');
  await createUser(zeroUserEmail, 'Zero Member');
  const disabledUserId = await createUser(disabledUserEmail, 'Disabled Member');

  const createPharmacy = async (slug, name, status) => {
    const { data, error } = await admin
      .from('pharmacies')
      .insert({
        slug,
        legal_name: `${name} Legal`,
        display_name: name,
        pharmacy_type: 'retail',
        status,
        address_line: '10 Test Road',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226010',
      })
      .select('id')
      .single();
    assert.equal(error, null);
    createdPharmacyIds.push(data.id);
    return data.id;
  };

  const phAId = await createPharmacy(
    `ovw-a-${suffix}`,
    'Pharmacy A',
    'pending_review'
  );
  const phBId = await createPharmacy(`ovw-b-${suffix}`, 'Pharmacy B', 'draft');
  const phCId = await createPharmacy(
    `ovw-c-${suffix}`,
    'Pharmacy C',
    'approved_active'
  );

  await admin.from('pharmacy_memberships').insert([
    { pharmacy_id: phAId, user_id: multiUserId, member_role: 'owner' },
    { pharmacy_id: phBId, user_id: multiUserId, member_role: 'staff' },
    { pharmacy_id: phCId, user_id: singleUserId, member_role: 'owner' },
  ]);

  // Seed 3 applications on Pharmacy A and 2 on Pharmacy B (to verify tenant isolation & pagination)
  await admin.from('pharmacy_applications').insert([
    {
      pharmacy_id: phAId,
      application_type: 'initial_onboarding',
      submitted_by: multiUserId,
      payload_snapshot: { secretInternal: 'do-not-expose' },
      status: 'needs_correction',
      decision_note: 'Fix address',
    },
    {
      pharmacy_id: phAId,
      application_type: 'initial_onboarding',
      submitted_by: multiUserId,
      payload_snapshot: { secretInternal: 'do-not-expose' },
      status: 'pending_review',
    },
    {
      pharmacy_id: phAId,
      application_type: 're_verification',
      submitted_by: multiUserId,
      payload_snapshot: { secretInternal: 'do-not-expose' },
      status: 'pending_review',
    },
    {
      pharmacy_id: phBId,
      application_type: 'initial_onboarding',
      submitted_by: multiUserId,
      payload_snapshot: { secretInternal: 'pharmacy-b-only' },
      status: 'pending_review',
    },
    {
      pharmacy_id: phBId,
      application_type: 'initial_onboarding',
      submitted_by: multiUserId,
      payload_snapshot: { secretInternal: 'pharmacy-b-only' },
      status: 'pending_review',
    },
  ]);

  const multiCookie = await loginCookie(multiUserEmail);
  const singleCookie = await loginCookie(singleUserEmail);
  const zeroCookie = await loginCookie(zeroUserEmail);
  const disabledCookie = await loginCookie(disabledUserEmail);

  // Disabled account mid-session -> 403 ACCOUNT_DISABLED
  await admin
    .from('user_profiles')
    .update({ status: 'disabled' })
    .eq('id', disabledUserId);
  const disRes = await fetch(`${APP_BASE_URL}/api/v1/pharmacy/overview`, {
    headers: { Cookie: disabledCookie },
  });
  assert.equal(disRes.status, 403);
  assert.equal((await disRes.json()).error?.code, 'ACCOUNT_DISABLED');

  // Zero-membership user -> 403 FORBIDDEN on both
  for (const path of [
    '/api/v1/pharmacy/overview',
    '/api/v1/pharmacy/applications',
  ]) {
    const zRes = await fetch(`${APP_BASE_URL}${path}`, {
      headers: { Cookie: zeroCookie },
    });
    assert.equal(zRes.status, 403);
    assert.equal((await zRes.json()).error?.code, 'FORBIDDEN');
  }

  // Multi-membership without pharmacyId -> 403 FORBIDDEN on both
  for (const path of [
    '/api/v1/pharmacy/overview',
    '/api/v1/pharmacy/applications',
  ]) {
    const ambigRes = await fetch(`${APP_BASE_URL}${path}`, {
      headers: { Cookie: multiCookie },
    });
    assert.equal(ambigRes.status, 403);
    assert.equal((await ambigRes.json()).error?.code, 'FORBIDDEN');
  }

  // Multi-membership with Pharmacy A (owner) -> 200 overview & applications scoped strictly to A
  const ovwARes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/overview?pharmacyId=${phAId}`,
    { headers: { Cookie: multiCookie } }
  );
  assert.equal(ovwARes.status, 200);
  const ovwABody = await ovwARes.json();
  assert.equal(ovwABody.pharmacy.id, phAId);
  assert.equal(ovwABody.membership.memberRole, 'owner');
  assert.equal(ovwABody.counts.applications.total, 3);
  assert.equal(ovwABody.counts.applications.pendingReview, 2);
  assert.equal('storefront_image_doc_id' in ovwABody.pharmacy, false);

  // Multi-membership with Pharmacy B (staff) -> overview 200, applications 403 FORBIDDEN
  const ovwBRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/overview?pharmacyId=${phBId}`,
    { headers: { Cookie: multiCookie } }
  );
  assert.equal(ovwBRes.status, 200);
  assert.equal((await ovwBRes.json()).membership.memberRole, 'staff');

  const appsBRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/applications?pharmacyId=${phBId}`,
    { headers: { Cookie: multiCookie } }
  );
  assert.equal(appsBRes.status, 403);
  assert.equal((await appsBRes.json()).error?.code, 'FORBIDDEN');

  // Cross-tenant IDOR: Single-pharmacy owner (C) requesting Pharmacy A -> 403 FORBIDDEN
  for (const path of [
    `/api/v1/pharmacy/overview?pharmacyId=${phAId}`,
    `/api/v1/pharmacy/applications?pharmacyId=${phAId}`,
  ]) {
    const idorRes = await fetch(`${APP_BASE_URL}${path}`, {
      headers: { Cookie: singleCookie },
    });
    assert.equal(idorRes.status, 403);
    assert.equal((await idorRes.json()).error?.code, 'FORBIDDEN');
  }

  // Single-membership user without pharmacyId -> 200 empty applications
  const singleAppsRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/applications`,
    { headers: { Cookie: singleCookie } }
  );
  assert.equal(singleAppsRes.status, 200);
  const singleAppsBody = await singleAppsRes.json();
  assert.deepEqual(singleAppsBody, {
    items: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });

  // Pagination & status filter on Pharmacy A (3 total, 2 pending_review)
  const pagedRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/applications?pharmacyId=${phAId}&status=pending_review&page=1&pageSize=1`,
    { headers: { Cookie: multiCookie } }
  );
  assert.equal(pagedRes.status, 200);
  const pagedBody = await pagedRes.json();
  assert.equal(pagedBody.items.length, 1);
  assert.equal(pagedBody.pagination.total, 2);
  assert.equal(pagedBody.pagination.totalPages, 2);
  assert.equal(pagedBody.items[0].pharmacyId, phAId);
  assert.equal('submitted_by' in pagedBody.items[0], false);
  assert.equal('reviewed_by' in pagedBody.items[0], false);
  assert.equal('payload_snapshot' in pagedBody.items[0], false);

  // Validation errors -> 400
  for (const badQuery of [
    '/api/v1/pharmacy/overview?pharmacyId=not-a-uuid',
    '/api/v1/pharmacy/overview?extra=1',
    `/api/v1/pharmacy/applications?pharmacyId=${phAId}&status=invalid_status`,
    `/api/v1/pharmacy/applications?pharmacyId=${phAId}&pageSize=51`,
    `/api/v1/pharmacy/applications?pharmacyId=${phAId}&page=0`,
  ]) {
    const badRes = await fetch(`${APP_BASE_URL}${badQuery}`, {
      headers: { Cookie: multiCookie },
    });
    assert.equal(badRes.status, 400, `Expected 400 for ${badQuery}`);
  }

  // Rate-limit enforcement on pharmacy_read (60/min -> 429)
  let hit429 = false;
  for (let i = 0; i < 65; i++) {
    const rlRes = await fetch(`${APP_BASE_URL}/api/v1/pharmacy/overview`, {
      headers: { Cookie: singleCookie },
    });
    if (rlRes.status === 429) {
      hit429 = true;
      break;
    }
  }
  assert.equal(hit429, true, 'Expected 429 rate limit on pharmacy_read');
});
