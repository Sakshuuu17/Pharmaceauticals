import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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

const admin = createClient(LOCAL_SUPABASE_URL, LOCAL_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const anonClient = createClient(LOCAL_SUPABASE_URL, LOCAL_ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const password = 'StrongPassword#2026!';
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

async function createAndLoginUser(
  email,
  emailConfirm = true,
  globalRole = null
) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: emailConfirm,
    user_metadata: { full_name: email.split('@')[0] },
  });
  assert.equal(error, null);
  createdUserIds.push(data.user.id);

  if (globalRole) {
    await admin.from('user_roles').insert({
      user_id: data.user.id,
      role: globalRole,
    });
  }

  if (!emailConfirm) {
    const { data: signInData } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });
    assert.ok(signInData);
    return { userId: data.user.id, cookie: '' };
  }

  const res = await fetch(`${APP_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200);
  return {
    userId: data.user.id,
    cookie: extractCookieHeader(res.headers.getSetCookie()),
  };
}

test.after(async () => {
  for (const pharmacyId of createdPharmacyIds) {
    await admin
      .from('pharmacy_applications')
      .delete()
      .eq('pharmacy_id', pharmacyId);
    await admin
      .from('pharmacy_memberships')
      .delete()
      .eq('pharmacy_id', pharmacyId);
    await admin.from('pharmacies').delete().eq('id', pharmacyId);
  }
  for (const userId of createdUserIds) {
    await admin.from('user_roles').delete().eq('user_id', userId);
    await admin.from('user_profiles').delete().eq('id', userId);
    await admin.auth.admin.deleteUser(userId);
  }
});

test('ONB-AUD-01..04 & Profile Management: concurrency, actorRole, UUID validation, staff/unverified 403, and re-verification', async () => {
  const owner = await createAndLoginUser(`p-owner-${suffix}@pharmasite.local`);
  const manager = await createAndLoginUser(
    `p-admin-${suffix}@pharmasite.local`
  );
  const staff = await createAndLoginUser(`p-staff-${suffix}@pharmasite.local`);
  const outsider = await createAndLoginUser(
    `p-outsider-${suffix}@pharmasite.local`
  );
  const admin1 = await createAndLoginUser(
    `p-super1-${suffix}@pharmasite.local`,
    true,
    'super_admin'
  );
  const admin2 = await createAndLoginUser(
    `p-super2-${suffix}@pharmasite.local`,
    true,
    'super_admin'
  );

  // PROF-AUD-01: Authenticated user with unverified email -> 403 on onboarding draft, no DB writes
  const unverifiedUser = await createAndLoginUser(
    `p-unverified-${suffix}@pharmasite.local`,
    true
  );
  execFileSync('docker', [
    'exec',
    'supabase_db_pharmasite-local',
    'psql',
    '-U',
    'postgres',
    '-d',
    'postgres',
    '-c',
    `UPDATE auth.users SET email_confirmed_at = NULL WHERE id = '${unverifiedUser.userId}';`,
  ]);
  const { data: checkUnv } = await admin.auth.admin.getUserById(
    unverifiedUser.userId
  );
  assert.equal(checkUnv.user?.email_confirmed_at ?? null, null);

  const unverifiedDraftRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/draft`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: unverifiedUser.cookie,
      },
      body: JSON.stringify({
        legalName: `Unverified Pharmacy ${suffix}`,
        displayName: `Unverified Pharmacy ${suffix}`,
        slug: `unv-pharma-${suffix}`,
        pharmacyType: 'retail',
        addressLine: '10 Unverified St',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226001',
      }),
    }
  );
  assert.equal(unverifiedDraftRes.status, 403);
  const unvBody = await unverifiedDraftRes.json();
  assert.equal(unvBody.error?.code, 'EMAIL_NOT_VERIFIED');

  const { data: unvPharmCheck } = await admin
    .from('pharmacies')
    .select('id')
    .eq('slug', `unv-pharma-${suffix}`);
  assert.equal(unvPharmCheck?.length ?? 0, 0);

  // Confirm email and verify the same authenticated user can now create a draft (201)
  await admin.auth.admin.updateUserById(unverifiedUser.userId, {
    email_confirm: true,
  });
  const verifiedDraftRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/draft`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: unverifiedUser.cookie,
      },
      body: JSON.stringify({
        legalName: `Verified Pharmacy ${suffix}`,
        displayName: `Verified Pharmacy ${suffix}`,
        slug: `ver-pharma-${suffix}`,
        pharmacyType: 'retail',
        addressLine: '11 Verified St',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226001',
      }),
    }
  );
  assert.equal(verifiedDraftRes.status, 201);
  const { pharmacyId: verPharmId } = await verifiedDraftRes.json();
  createdPharmacyIds.push(verPharmId);

  // ONB-AUD-03: Malformed & nonexistent UUID on admin application detail page
  const badUuidPage = await fetch(
    `${APP_BASE_URL}/admin/applications/not-a-uuid`,
    { headers: { Cookie: admin1.cookie }, redirect: 'manual' }
  );
  assert.equal(badUuidPage.status, 404);

  const missingUuidPage = await fetch(
    `${APP_BASE_URL}/admin/applications/99999999-9999-4999-8999-999999999999`,
    { headers: { Cookie: admin1.cookie }, redirect: 'manual' }
  );
  assert.equal(missingUuidPage.status, 404);

  // Create draft as owner
  const slug = `prof-pharma-${suffix}`;
  const draftRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/draft`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        legalName: `Profile Pharmacy ${suffix} Pvt Ltd`,
        displayName: `Profile Pharmacy ${suffix}`,
        slug,
        pharmacyType: 'retail',
        addressLine: '45 Hazratganj Lane',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226001',
      }),
    }
  );
  assert.equal(draftRes.status, 201);
  const { pharmacyId } = await draftRes.json();
  createdPharmacyIds.push(pharmacyId);

  // Add admin and staff memberships
  await admin.from('pharmacy_memberships').insert([
    {
      pharmacy_id: pharmacyId,
      user_id: manager.userId,
      member_role: 'admin',
      is_active: true,
    },
    {
      pharmacy_id: pharmacyId,
      user_id: staff.userId,
      member_role: 'staff',
      is_active: true,
    },
  ]);

  // ONB-AUD-04: staff attempting onboarding draft/submit -> 403
  const staffSubmit = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/submit`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: staff.cookie },
      body: JSON.stringify({ pharmacyId, attestationAccepted: true }),
    }
  );
  assert.equal(staffSubmit.status, 403);

  // ONB-AUD-01: Concurrent submission (owner vs admin simultaneously) -> 1 wins (200), 1 loses (409)
  const [sub1, sub2] = await Promise.all([
    fetch(`${APP_BASE_URL}/api/v1/pharmacy/onboarding/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({ pharmacyId, attestationAccepted: true }),
    }),
    fetch(`${APP_BASE_URL}/api/v1/pharmacy/onboarding/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: manager.cookie },
      body: JSON.stringify({ pharmacyId, attestationAccepted: true }),
    }),
  ]);
  const subStatuses = [sub1.status, sub2.status].sort();
  assert.deepEqual(
    subStatuses,
    [200, 409],
    `Expected [200, 409] on concurrent submit, got ${JSON.stringify(subStatuses)}`
  );

  const { data: appsAfterSub } = await admin
    .from('pharmacy_applications')
    .select('id, status')
    .eq('pharmacy_id', pharmacyId);
  assert.equal(appsAfterSub?.length, 1);
  const applicationId = appsAfterSub[0].id;

  // ONB-AUD-01: Concurrent Super Admin decision (admin1 vs admin2 simultaneously) -> 1 wins (200), 1 loses (409)
  const [dec1, dec2] = await Promise.all([
    fetch(
      `${APP_BASE_URL}/api/v1/admin/applications/${applicationId}/decision`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: admin1.cookie },
        body: JSON.stringify({
          decision: 'approved_active',
          decisionNote: 'Approved by Admin 1',
        }),
      }
    ),
    fetch(
      `${APP_BASE_URL}/api/v1/admin/applications/${applicationId}/decision`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: admin2.cookie },
        body: JSON.stringify({
          decision: 'approved_active',
          decisionNote: 'Approved by Admin 2',
        }),
      }
    ),
  ]);
  const decStatuses = [dec1.status, dec2.status].sort();
  assert.deepEqual(
    decStatuses,
    [200, 409],
    `Expected [200, 409] on concurrent decision, got ${JSON.stringify(decStatuses)}`
  );

  // Profile Management & Field-Level Permissions
  // 1. Cross-tenant outsider -> 403
  const outsiderGet = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/profile?pharmacyId=${pharmacyId}`,
    { headers: { Cookie: outsider.cookie } }
  );
  assert.equal(outsiderGet.status, 403);

  // 2. staff can GET profile (200) but CANNOT PATCH profile (403)
  const staffGet = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/profile?pharmacyId=${pharmacyId}`,
    { headers: { Cookie: staff.cookie } }
  );
  assert.equal(staffGet.status, 200);

  const staffPatch = await fetch(`${APP_BASE_URL}/api/v1/pharmacy/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: staff.cookie },
    body: JSON.stringify({
      pharmacyId,
      displayName: 'Staff Unauthorized Edit',
    }),
  });
  assert.equal(staffPatch.status, 403);

  // 3. admin (manager) CAN PATCH non-legal profile fields -> 200 & ONB-AUD-02 logs actorRole='admin'
  const adminPatch = await fetch(`${APP_BASE_URL}/api/v1/pharmacy/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Cookie: manager.cookie },
    body: JSON.stringify({
      pharmacyId,
      displayName: `Updated Display ${suffix}`,
      publicPhone: '+91-9876543210',
      description: 'Verified local community pharmacy.',
    }),
  });
  assert.equal(adminPatch.status, 200);

  const { data: profileAudit } = await admin
    .from('audit_logs')
    .select('actor_role, action')
    .eq('pharmacy_id', pharmacyId)
    .eq('action', 'pharmacy.profile.updated')
    .single();
  assert.equal(profileAudit?.actor_role, 'admin');

  // 4. Direct anon view access is denied (42501) after Migration 015; admin view check confirms description exposed & legal_name omitted
  const { data: anonView, error: anonViewErr } = await anonClient
    .from('public_pharmacy_profiles')
    .select('*')
    .eq('id', pharmacyId)
    .single();
  assert.equal(anonView, null);
  assert.equal(anonViewErr?.code, '42501');

  const { data: publicView, error: adminViewErr } = await admin
    .from('public_pharmacy_profiles')
    .select('*')
    .eq('id', pharmacyId)
    .single();
  assert.equal(adminViewErr, null);
  assert.equal(publicView?.display_name, `Updated Display ${suffix}`);
  assert.equal(publicView?.description, 'Verified local community pharmacy.');
  assert.equal('legal_name' in (publicView ?? {}), false);

  // 5. admin CANNOT request legal identity re-verification (403); owner CAN (201)
  const managerReverify = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/reverification`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: manager.cookie },
      body: JSON.stringify({
        pharmacyId,
        legalName: `Updated Legal ${suffix}`,
        addressLine: '45 Hazratganj Lane',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226001',
        reason: 'Manager attempting owner-only re-verification.',
      }),
    }
  );
  assert.equal(managerReverify.status, 403);

  // PROF-AUD-02: Concurrent owner re-verification requests -> [201, 409], only 1 application created
  const [ownerReverify1, ownerReverify2] = await Promise.all([
    fetch(`${APP_BASE_URL}/api/v1/pharmacy/reverification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        pharmacyId,
        legalName: `Updated Legal ${suffix}`,
        addressLine: '46 Hazratganj Lane',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226001',
        reason: 'Moved to adjacent premises.',
      }),
    }),
    fetch(`${APP_BASE_URL}/api/v1/pharmacy/reverification`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        pharmacyId,
        legalName: `Updated Legal ${suffix}`,
        addressLine: '46 Hazratganj Lane',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226001',
        reason: 'Concurrent re-verification request.',
      }),
    }),
  ]);
  assert.deepEqual(
    [ownerReverify1.status, ownerReverify2.status].sort(),
    [201, 409]
  );

  const { data: reverifApps } = await admin
    .from('pharmacy_applications')
    .select('id')
    .eq('pharmacy_id', pharmacyId)
    .eq('application_type', 're_verification');
  assert.equal(reverifApps?.length, 1);
});
