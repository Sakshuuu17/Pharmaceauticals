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

const admin = createClient(LOCAL_SUPABASE_URL, LOCAL_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
const password = 'StrongPassword#2026!';
const applicantEmail = `onb-applicant-${suffix}@pharmasite.local`;
const otherEmail = `onb-other-${suffix}@pharmasite.local`;
const reviewerEmail = `onb-reviewer-${suffix}@pharmasite.local`;
const superAdminEmail = `onb-admin-${suffix}@pharmasite.local`;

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
    user_metadata: { full_name: email.split('@')[0], role: 'super_admin' },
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

test('Full Phase 2D.1 onboarding lifecycle, RBAC, self-approval, and tenant isolation', async () => {
  // 1. Unauthenticated creation -> 401
  const unauthDraft = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/draft`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }
  );
  assert.equal(unauthDraft.status, 401);

  const applicant = await createAndLoginUser(applicantEmail, true);
  const otherUser = await createAndLoginUser(otherEmail, true);
  const reviewer = await createAndLoginUser(
    reviewerEmail,
    true,
    'support_reviewer'
  );
  const superAdmin = await createAndLoginUser(
    superAdminEmail,
    true,
    'super_admin'
  );

  // 2. Create draft (even with forged status:'approved_active' in payload)
  const slugA = `test-pharma-${suffix}`;
  const draftPayload = {
    legalName: `Test Pharmacy ${suffix} Pvt Ltd`,
    displayName: `Test Pharmacy ${suffix}`,
    slug: slugA,
    pharmacyType: 'retail',
    addressLine: '101 Gomti Nagar',
    district: 'Lucknow',
    city: 'Lucknow',
    pincode: '226010',
    status: 'approved_active',
  };

  const createRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/draft`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: applicant.cookie,
      },
      body: JSON.stringify(draftPayload),
    }
  );
  assert.equal(createRes.status, 201);
  const createBody = await createRes.json();
  assert.equal(createBody.status, 'draft');
  const pharmacyId = createBody.pharmacyId;
  createdPharmacyIds.push(pharmacyId);

  // 3. Duplicate application / slug -> 409
  const dupSlugRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/draft`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: applicant.cookie,
      },
      body: JSON.stringify(draftPayload),
    }
  );
  assert.equal(dupSlugRes.status, 409);

  // 4 & 5. Cross-tenant & forged pharmacyId access -> 403
  const crossTenantEdit = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/draft`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: otherUser.cookie,
      },
      body: JSON.stringify({ ...draftPayload, pharmacyId }),
    }
  );
  assert.equal(crossTenantEdit.status, 403);

  // 6 & 7. Direct PostgREST status mutation by applicant must fail (42501)
  const directClient = createClient(LOCAL_SUPABASE_URL, LOCAL_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  await directClient.auth.signInWithPassword({
    email: applicantEmail,
    password,
  });
  const { error: statusPatchErr } = await directClient
    .from('pharmacies')
    .update({ status: 'approved_active' })
    .eq('id', pharmacyId);
  assert.ok(statusPatchErr, 'Direct PostgREST status update must fail');

  // 8. Submit application -> pending_review
  const submitRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/submit`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: applicant.cookie,
      },
      body: JSON.stringify({ pharmacyId, attestationAccepted: true }),
    }
  );
  assert.equal(submitRes.status, 200);
  const submitBody = await submitRes.json();
  assert.equal(submitBody.status, 'pending_review');
  const applicationId = submitBody.applicationId;

  // 11 & 12. Repeated submission & editing locked draft while pending_review -> 409
  const repeatSubmit = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/submit`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: applicant.cookie,
      },
      body: JSON.stringify({ pharmacyId, attestationAccepted: true }),
    }
  );
  assert.equal(repeatSubmit.status, 409);

  const editLocked = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/draft`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: applicant.cookie,
      },
      body: JSON.stringify({ ...draftPayload, pharmacyId }),
    }
  );
  assert.equal(editLocked.status, 409);

  // 9. support_reviewer can read queue but CANNOT decide (403)
  const reviewerList = await fetch(
    `${APP_BASE_URL}/api/v1/admin/applications`,
    {
      headers: { Cookie: reviewer.cookie },
    }
  );
  assert.equal(reviewerList.status, 200);

  const reviewerDecide = await fetch(
    `${APP_BASE_URL}/api/v1/admin/applications/${applicationId}/decision`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: reviewer.cookie,
      },
      body: JSON.stringify({
        decision: 'approved_active',
        decisionNote: 'Reviewer trying to approve',
      }),
    }
  );
  assert.equal(reviewerDecide.status, 403);

  // 10. Self-approval blocked even if user holds super_admin role
  await admin.from('user_roles').insert({
    user_id: applicant.userId,
    role: 'super_admin',
  });
  const selfApprove = await fetch(
    `${APP_BASE_URL}/api/v1/admin/applications/${applicationId}/decision`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: applicant.cookie,
      },
      body: JSON.stringify({
        decision: 'approved_active',
        decisionNote: 'Self approval attempt',
      }),
    }
  );
  assert.equal(selfApprove.status, 403);
  await admin
    .from('user_roles')
    .delete()
    .eq('user_id', applicant.userId)
    .eq('role', 'super_admin');

  // Super Admin requests corrections -> needs_correction
  const correctionRes = await fetch(
    `${APP_BASE_URL}/api/v1/admin/applications/${applicationId}/decision`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: superAdmin.cookie,
      },
      body: JSON.stringify({
        decision: 'needs_correction',
        decisionNote: 'Please clarify street landmark in address.',
      }),
    }
  );
  assert.equal(correctionRes.status, 200);

  // Applicant edits & resubmits
  const editRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/draft`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: applicant.cookie,
      },
      body: JSON.stringify({
        ...draftPayload,
        pharmacyId,
        addressLine: '101 Gomti Nagar, Near Reserve Bank',
      }),
    }
  );
  assert.equal(editRes.status, 200);

  const resubmitRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/submit`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: applicant.cookie,
      },
      body: JSON.stringify({ pharmacyId, attestationAccepted: true }),
    }
  );
  assert.equal(resubmitRes.status, 200);
  const resubmitBody = await resubmitRes.json();
  const secondAppId = resubmitBody.applicationId;

  // Super Admin approves resubmitted application
  const approveRes = await fetch(
    `${APP_BASE_URL}/api/v1/admin/applications/${secondAppId}/decision`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: superAdmin.cookie,
      },
      body: JSON.stringify({
        decision: 'approved_active',
        decisionNote: 'Completeness check passed.',
      }),
    }
  );
  assert.equal(approveRes.status, 200);
  const approveBody = await approveRes.json();
  assert.equal(approveBody.status, 'approved_active');

  // 13. Inactive membership cannot mutate
  await admin
    .from('pharmacy_memberships')
    .update({ is_active: false })
    .eq('pharmacy_id', pharmacyId)
    .eq('user_id', applicant.userId);

  const inactiveSubmit = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/submit`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: applicant.cookie,
      },
      body: JSON.stringify({ pharmacyId, attestationAccepted: true }),
    }
  );
  assert.equal(inactiveSubmit.status, 403);

  // 15. Verify audit_logs recorded all lifecycle events
  const { data: auditRows } = await admin
    .from('audit_logs')
    .select('action')
    .eq('pharmacy_id', pharmacyId);
  const actions = (auditRows ?? []).map((r) => r.action);
  for (const expectedAction of [
    'pharmacy.draft.created',
    'pharmacy.application.submitted',
    'pharmacy.application.correction_requested',
    'pharmacy.draft.updated',
    'pharmacy.application.resubmitted',
    'pharmacy.application.approved',
  ]) {
    assert.ok(
      actions.includes(expectedAction),
      `Missing audit action: ${expectedAction}`
    );
  }
});
