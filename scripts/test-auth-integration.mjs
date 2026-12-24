import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const LOCAL_SUPABASE_URL =
  process.env.LOCAL_SUPABASE_URL ?? 'http://127.0.0.1:55321';
const LOCAL_ANON_KEY = process.env.LOCAL_SUPABASE_ANON_KEY;
const LOCAL_SERVICE_ROLE_KEY = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const MAILPIT_URL = process.env.LOCAL_MAILPIT_URL ?? 'http://127.0.0.1:55324';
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

const anonClient = createClient(LOCAL_SUPABASE_URL, LOCAL_ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const uniqueSuffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const testEmail = `auth-test-${uniqueSuffix}@pharmasite.local`;
const unconfirmedEmail = `unconfirmed-${uniqueSuffix}@pharmasite.local`;
const initialPassword = 'StrongPassword#2026!';
const updatedPassword = 'UpdatedStrongPassword#2026!';
let createdUserId = null;
let unconfirmedUserId = null;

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

test.after(async () => {
  if (createdUserId) {
    await admin.from('user_profiles').delete().eq('id', createdUserId);
    await admin.auth.admin.deleteUser(createdUserId);
  }
  if (unconfirmedUserId) {
    await admin.from('user_profiles').delete().eq('id', unconfirmedUserId);
    await admin.auth.admin.deleteUser(unconfirmedUserId);
  }
});

test('1. Registration, privilege escalation prevention, and non-enumerating login for unconfirmed accounts (AUTH-AUD-01)', async () => {
  const res = await fetch(`${APP_BASE_URL}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Dr. Test Pharmacist',
      email: testEmail,
      password: initialPassword,
      role: 'super_admin',
      member_role: 'owner',
    }),
  });
  assert.equal(res.status, 201);

  const { data: usersData } = await admin.auth.admin.listUsers();
  const user = usersData.users.find((u) => u.email === testEmail);
  assert.ok(user);
  createdUserId = user.id;

  // Create an explicitly unconfirmed user to verify AUTH-AUD-01 regardless of local auto-confirm config
  const { data: unconfirmedData, error: unconfirmedErr } =
    await admin.auth.admin.createUser({
      email: unconfirmedEmail,
      password: initialPassword,
      email_confirm: false,
    });
  assert.equal(unconfirmedErr, null);
  unconfirmedUserId = unconfirmedData.user.id;

  // Unconfirmed login must return identical generic 401 INVALID_CREDENTIALS
  const unconfirmedLogin = await fetch(`${APP_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: unconfirmedEmail,
      password: initialPassword,
    }),
  });
  assert.equal(unconfirmedLogin.status, 401);
  const unconfirmedBody = await unconfirmedLogin.json();
  assert.equal(unconfirmedBody.error?.code, 'INVALID_CREDENTIALS');

  // Verify zero roles / memberships
  const { data: roles } = await admin
    .from('user_roles')
    .select('role')
    .eq('user_id', createdUserId);
  assert.equal(roles?.length ?? 0, 0);

  const { data: memberships } = await admin
    .from('pharmacy_memberships')
    .select('id')
    .eq('user_id', createdUserId);
  assert.equal(memberships?.length ?? 0, 0);
});

test('2. Login, HttpOnly cookie enforcement, logout cookie clearing, and post-logout session invalidation', async () => {
  assert.ok(createdUserId);
  await admin.auth.admin.updateUserById(createdUserId, {
    email_confirm: true,
  });

  const loginRes = await fetch(`${APP_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: testEmail,
      password: initialPassword,
      next: '//evil.com',
    }),
  });
  assert.equal(loginRes.status, 200);
  const loginBody = await loginRes.json();
  assert.equal(loginBody.redirectTo, '/pharmacy');

  const loginCookies = loginRes.headers.getSetCookie();
  assert.ok(loginCookies.some((c) => c.toLowerCase().includes('httponly')));
  const cookieHeader = extractCookieHeader(loginCookies);
  assert.ok(cookieHeader.length > 0);

  const logoutRes = await fetch(`${APP_BASE_URL}/api/v1/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookieHeader },
  });
  assert.equal(logoutRes.status, 200);
  const logoutSetCookies = logoutRes.headers.getSetCookie();
  assert.ok(
    logoutSetCookies.length > 0,
    'Logout must emit Set-Cookie clearing directives'
  );

  // Old session must no longer be accepted by protected reset-password API
  const postLogoutReset = await fetch(
    `${APP_BASE_URL}/api/v1/auth/reset-password`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader,
      },
      body: JSON.stringify({
        password: updatedPassword,
        confirmPassword: updatedPassword,
      }),
    }
  );
  assert.equal(postLogoutReset.status, 401);
});

test('3. End-to-end password recovery via Mailpit, callback hardening, password update, and old password rejection', async () => {
  // Invalid email rejected
  const badForgot = await fetch(`${APP_BASE_URL}/api/v1/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'bad-email' }),
  });
  assert.equal(badForgot.status, 400);

  // Unregistered email returns generic 200
  const unknownForgot = await fetch(
    `${APP_BASE_URL}/api/v1/auth/forgot-password`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `nobody-${uniqueSuffix}@pharmasite.local`,
      }),
    }
  );
  assert.equal(unknownForgot.status, 200);

  // Clear Mailpit inbox before real recovery request
  await fetch(`${MAILPIT_URL}/api/v1/messages`, { method: 'DELETE' });

  // Valid forgot-password request
  const forgotRes = await fetch(`${APP_BASE_URL}/api/v1/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: testEmail }),
  });
  assert.equal(forgotRes.status, 200);
  const forgotCookies = extractCookieHeader(forgotRes.headers.getSetCookie());

  // Poll Mailpit for recovery email
  let recoveryHref = null;
  for (let i = 0; i < 15; i += 1) {
    const listRes = await fetch(`${MAILPIT_URL}/api/v1/messages`);
    const listJson = await listRes.json();
    const msg = listJson.messages?.find((m) =>
      m.To?.some((t) => t.Address === testEmail)
    );
    if (msg) {
      const detailRes = await fetch(`${MAILPIT_URL}/api/v1/message/${msg.ID}`);
      const detailJson = await detailRes.json();
      const bodyText = `${detailJson.Text ?? ''} ${detailJson.HTML ?? ''}`;
      const match = bodyText.match(/https?:\/\/[^\s"']*verify\?[^\s"']+/i);
      if (match) {
        recoveryHref = match[0].replace(/&amp;/g, '&');
        break;
      }
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(recoveryHref, 'Mailpit must receive Supabase recovery link');

  // Hit Supabase verify endpoint without auto-following so we capture the callback URL
  const verifyRes = await fetch(recoveryHref, { redirect: 'manual' });
  const callbackLocation = verifyRes.headers.get('location');
  assert.ok(callbackLocation, 'Supabase verify must redirect to callback');

  const callbackUrl = new URL(callbackLocation);
  // Rewrite host to test server port and inject malicious `next` to test AUTH-AUD-03
  const localCallback = `${APP_BASE_URL}${callbackUrl.pathname}${callbackUrl.search}&type=recovery&next=https://evil.com`;

  const cbRes = await fetch(localCallback, {
    redirect: 'manual',
    headers: forgotCookies ? { Cookie: forgotCookies } : {},
  });
  assert.equal(cbRes.status, 307);
  const cbLocation = cbRes.headers.get('location');
  assert.ok(
    cbLocation?.endsWith('/reset-password'),
    `Expected redirect to /reset-password, got ${cbLocation}`
  );

  const recoveryCookies = extractCookieHeader(cbRes.headers.getSetCookie());
  assert.ok(recoveryCookies.length > 0, 'Callback must set recovery session');

  // Reused token/code must fail
  const reuseRes = await fetch(localCallback, {
    redirect: 'manual',
    headers: forgotCookies ? { Cookie: forgotCookies } : {},
  });
  assert.equal(reuseRes.status, 307);
  assert.ok(
    reuseRes.headers
      .get('location')
      ?.endsWith('/login?error=auth_callback_failed')
  );

  // Invalid recovery token fails safely
  const invalidTokenRes = await fetch(
    `${APP_BASE_URL}/auth/callback?token_hash=invalid-hash&type=recovery`,
    { redirect: 'manual' }
  );
  assert.equal(invalidTokenRes.status, 307);
  assert.ok(
    invalidTokenRes.headers
      .get('location')
      ?.endsWith('/login?error=auth_callback_failed')
  );

  // Password confirmation mismatch rejected
  const mismatchRes = await fetch(
    `${APP_BASE_URL}/api/v1/auth/reset-password`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: recoveryCookies,
      },
      body: JSON.stringify({
        password: updatedPassword,
        confirmPassword: 'DifferentPassword#2026!',
      }),
    }
  );
  assert.equal(mismatchRes.status, 400);

  // Password policy violation rejected
  const shortRes = await fetch(`${APP_BASE_URL}/api/v1/auth/reset-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: recoveryCookies,
    },
    body: JSON.stringify({
      password: 'short',
      confirmPassword: 'short',
    }),
  });
  assert.equal(shortRes.status, 400);

  // Valid password update
  const resetRes = await fetch(`${APP_BASE_URL}/api/v1/auth/reset-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: recoveryCookies,
    },
    body: JSON.stringify({
      password: updatedPassword,
      confirmPassword: updatedPassword,
    }),
  });
  assert.equal(resetRes.status, 200);
  const resetBody = await resetRes.json();
  assert.equal(resetBody.ok, true);
  assert.equal(resetBody.redirectTo, '/login');

  // Recovery session invalidated after password reset
  const replayResetRes = await fetch(
    `${APP_BASE_URL}/api/v1/auth/reset-password`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: recoveryCookies,
      },
      body: JSON.stringify({
        password: updatedPassword,
        confirmPassword: updatedPassword,
      }),
    }
  );
  assert.equal(replayResetRes.status, 401);

  // Old password no longer authenticates
  const oldLoginRes = await fetch(`${APP_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: testEmail,
      password: initialPassword,
    }),
  });
  assert.equal(oldLoginRes.status, 401);

  // New password authenticates
  const newLoginRes = await fetch(`${APP_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: testEmail,
      password: updatedPassword,
    }),
  });
  assert.equal(newLoginRes.status, 200);
});

test('4. Audit logging records recovery/reset and rejects unauthorized anon inserts', async () => {
  assert.ok(createdUserId);
  const { data: logs } = await admin
    .from('audit_logs')
    .select('action')
    .eq('actor_user_id', createdUserId);
  const actions = (logs ?? []).map((l) => l.action);
  assert.ok(
    actions.includes('auth.password_reset'),
    'audit_logs must record auth.password_reset'
  );

  // Unauthorized anon insert into audit_logs must be rejected
  const { error: anonInsertError } = await anonClient
    .from('audit_logs')
    .insert({
      action: 'forged.event',
      actor_role: 'anonymous',
      entity_type: 'auth_user',
    });
  assert.ok(anonInsertError, 'anon insert into audit_logs must fail');
});

test('5. Disabled account remains blocked on login and protected routes remain guarded', async () => {
  assert.ok(createdUserId);
  await admin
    .from('user_profiles')
    .update({ status: 'disabled' })
    .eq('id', createdUserId);

  const disabledLogin = await fetch(`${APP_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: testEmail,
      password: updatedPassword,
    }),
  });
  assert.equal(disabledLogin.status, 403);

  const pharmacyRes = await fetch(`${APP_BASE_URL}/pharmacy`, {
    redirect: 'manual',
  });
  assert.equal(pharmacyRes.status, 307);
  assert.ok(
    pharmacyRes.headers.get('location')?.includes('/login?next=%2Fpharmacy')
  );
});

test('6. Route protection matrix: public routes, nested /pharmacy & /admin, tenant isolation, and role isolation', async () => {
  // Public routes return 200
  for (const path of [
    '/',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
  ]) {
    const res = await fetch(`${APP_BASE_URL}${path}`, { redirect: 'manual' });
    assert.equal(res.status, 200, `Expected 200 for public route ${path}`);
  }

  // Unauthenticated nested routes redirect cleanly without loops
  for (const path of ['/pharmacy/settings', '/admin/users']) {
    const res = await fetch(`${APP_BASE_URL}${path}`, { redirect: 'manual' });
    assert.equal(res.status, 307, `Expected 307 for unauthenticated ${path}`);
    assert.ok(
      res.headers
        .get('location')
        ?.includes(`/login?next=${encodeURIComponent(path)}`)
    );
  }

  // Re-enable our disposable test user to test authenticated role/membership routes
  await admin
    .from('user_profiles')
    .update({ status: 'active' })
    .eq('id', createdUserId);

  async function loginAsTestUser() {
    const res = await fetch(`${APP_BASE_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        password: updatedPassword,
      }),
    });
    assert.equal(res.status, 200);
    return extractCookieHeader(res.headers.getSetCookie());
  }

  const userCookie = await loginAsTestUser();

  // 0 memberships -> /pharmacy shows onboarding/empty state, /admin shows 403
  const noMemberPharm = await fetch(`${APP_BASE_URL}/pharmacy`, {
    headers: { Cookie: userCookie },
    redirect: 'manual',
  });
  assert.equal(noMemberPharm.status, 200);
  const noMemberHtml = await noMemberPharm.text();
  assert.ok(noMemberHtml.includes('No Active Pharmacy Membership'));

  const userToAdmin = await fetch(`${APP_BASE_URL}/admin`, {
    headers: { Cookie: userCookie },
    redirect: 'manual',
  });
  assert.equal(userToAdmin.status, 200);
  assert.ok(
    (await userToAdmin.text()).includes('Super Admin Access Required (403)')
  );

  // Assign membership to first seed pharmacy & verify cross-tenant rejection
  const { data: seedPharmacies } = await admin
    .from('pharmacies')
    .select('id, display_name')
    .limit(2);
  assert.ok(seedPharmacies && seedPharmacies.length >= 2);
  const pharmA = seedPharmacies[0];
  const pharmB = seedPharmacies[1];

  await admin.from('pharmacy_memberships').insert({
    pharmacy_id: pharmA.id,
    user_id: createdUserId,
    member_role: 'owner',
    is_active: true,
  });

  try {
    const ownerPharm = await fetch(`${APP_BASE_URL}/pharmacy`, {
      headers: { Cookie: userCookie },
      redirect: 'manual',
    });
    assert.equal(ownerPharm.status, 200);
    assert.ok((await ownerPharm.text()).includes(pharmA.display_name));

    const nestedPharm = await fetch(`${APP_BASE_URL}/pharmacy/settings`, {
      headers: { Cookie: userCookie },
      redirect: 'manual',
    });
    assert.equal(nestedPharm.status, 200);
    assert.ok((await nestedPharm.text()).includes('Pharmacy Settings (Shell)'));

    // Cross-tenant query param must be rejected with 403 view
    const crossTenant = await fetch(
      `${APP_BASE_URL}/pharmacy?pharmacyId=${pharmB.id}`,
      { headers: { Cookie: userCookie }, redirect: 'manual' }
    );
    assert.equal(crossTenant.status, 200);
    assert.ok(
      (await crossTenant.text()).includes('Pharmacy Access Denied (403)')
    );

    // Owner cannot access /admin
    const ownerToAdmin = await fetch(`${APP_BASE_URL}/admin/users`, {
      headers: { Cookie: userCookie },
      redirect: 'manual',
    });
    assert.equal(ownerToAdmin.status, 200);
    assert.ok(
      (await ownerToAdmin.text()).includes('Super Admin Access Required (403)')
    );
  } finally {
    await admin
      .from('pharmacy_memberships')
      .delete()
      .eq('user_id', createdUserId);
  }

  // support_reviewer must NOT receive Super Admin access
  await admin.from('user_roles').insert({
    user_id: createdUserId,
    role: 'support_reviewer',
  });
  try {
    const reviewerToAdmin = await fetch(`${APP_BASE_URL}/admin`, {
      headers: { Cookie: userCookie },
      redirect: 'manual',
    });
    assert.equal(reviewerToAdmin.status, 200);
    assert.ok(
      (await reviewerToAdmin.text()).includes(
        'Super Admin Access Required (403)'
      )
    );
  } finally {
    await admin.from('user_roles').delete().eq('user_id', createdUserId);
  }

  // super_admin CAN access /admin and /admin/users
  await admin.from('user_roles').insert({
    user_id: createdUserId,
    role: 'super_admin',
  });
  try {
    const adminHome = await fetch(`${APP_BASE_URL}/admin`, {
      headers: { Cookie: userCookie },
      redirect: 'manual',
    });
    assert.equal(adminHome.status, 200);
    assert.ok(
      (await adminHome.text()).includes('Super Admin Workspace (Shell)')
    );

    const adminNested = await fetch(`${APP_BASE_URL}/admin/users`, {
      headers: { Cookie: userCookie },
      redirect: 'manual',
    });
    assert.equal(adminNested.status, 200);
    assert.ok(
      (await adminNested.text()).includes('User &amp; Role Management')
    );
  } finally {
    await admin.from('user_roles').delete().eq('user_id', createdUserId);
  }
});
