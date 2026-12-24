import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const LOCAL_SUPABASE_URL =
  process.env.LOCAL_SUPABASE_URL ?? 'http://127.0.0.1:55321';
const LOCAL_ANON_KEY = process.env.LOCAL_SUPABASE_ANON_KEY;
const LOCAL_SERVICE_ROLE_KEY = process.env.LOCAL_SUPABASE_SERVICE_ROLE_KEY;
const APP_BASE_URL = process.env.TEST_APP_BASE_URL ?? 'http://127.0.0.1:3097';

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
const createdUserIds = [];
const createdPharmacyIds = [];

const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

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

async function createAndLoginUser(email, globalRole = null) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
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
      .from('pharmacies')
      .update({ storefront_image_doc_id: null })
      .eq('id', pharmacyId);
    const { data: docs } = await admin
      .from('documents')
      .select('id, bucket, object_path')
      .eq('pharmacy_id', pharmacyId);
    for (const d of docs ?? []) {
      await admin.storage.from(d.bucket).remove([d.object_path]);
    }
    await admin.from('documents').delete().eq('pharmacy_id', pharmacyId);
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

test('Phase 2D.3: Document upload, magic-byte rejection, signed URLs, concurrent review, and public_media promotion/revocation', async () => {
  const owner = await createAndLoginUser(
    `doc-owner-${suffix}@pharmasite.local`
  );
  const staff = await createAndLoginUser(
    `doc-staff-${suffix}@pharmasite.local`
  );
  const outsider = await createAndLoginUser(
    `doc-outsider-${suffix}@pharmasite.local`
  );
  const reviewer = await createAndLoginUser(
    `doc-rev-${suffix}@pharmasite.local`,
    'support_reviewer'
  );
  const admin1 = await createAndLoginUser(
    `doc-adm1-${suffix}@pharmasite.local`,
    'super_admin'
  );
  const admin2 = await createAndLoginUser(
    `doc-adm2-${suffix}@pharmasite.local`,
    'super_admin'
  );

  // Create draft pharmacy as owner
  const draftRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/onboarding/draft`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: owner.cookie },
      body: JSON.stringify({
        legalName: `Doc Pharmacy ${suffix} Pvt Ltd`,
        displayName: `Doc Pharmacy ${suffix}`,
        slug: `doc-pharma-${suffix}`,
        pharmacyType: 'retail',
        addressLine: '88 Civil Lines',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226001',
      }),
    }
  );
  assert.equal(draftRes.status, 201);
  const { pharmacyId } = await draftRes.json();
  createdPharmacyIds.push(pharmacyId);

  await admin.from('pharmacy_memberships').insert({
    pharmacy_id: pharmacyId,
    user_id: staff.userId,
    member_role: 'staff',
    is_active: true,
  });

  // 1. Anonymous upload -> 401
  const anonForm = new FormData();
  anonForm.append('pharmacyId', pharmacyId);
  anonForm.append('docCategory', 'licence_scan');
  anonForm.append(
    'file',
    new File([VALID_PDF], 'licence.pdf', { type: 'application/pdf' })
  );
  const anonRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/documents/upload`,
    {
      method: 'POST',
      body: anonForm,
    }
  );
  assert.equal(anonRes.status, 401);

  // 2. Staff & outsider upload -> 403
  const staffRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/documents/upload`,
    {
      method: 'POST',
      headers: { Cookie: staff.cookie },
      body: anonForm,
    }
  );
  assert.equal(staffRes.status, 403);

  const outsiderRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/documents/upload`,
    {
      method: 'POST',
      headers: { Cookie: outsider.cookie },
      body: anonForm,
    }
  );
  assert.equal(outsiderRes.status, 403);

  // 3. MIME-spoofed SVG disguised as PDF -> 400
  const spoofForm = new FormData();
  spoofForm.append('pharmacyId', pharmacyId);
  spoofForm.append('docCategory', 'licence_scan');
  spoofForm.append(
    'file',
    new File([Buffer.from('<svg>xss</svg>')], 'spoof.pdf', {
      type: 'application/pdf',
    })
  );
  const spoofRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/documents/upload`,
    {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: spoofForm,
    }
  );
  assert.equal(spoofRes.status, 400);

  // 4. Valid PDF licence_scan upload -> 201 (private_docs, pending_review, pending_scan)
  const validPdfForm = new FormData();
  validPdfForm.append('pharmacyId', pharmacyId);
  validPdfForm.append('docCategory', 'licence_scan');
  validPdfForm.append(
    'file',
    new File([VALID_PDF], 'licence.pdf', { type: 'application/pdf' })
  );
  const uploadRes = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/documents/upload`,
    {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: validPdfForm,
    }
  );
  assert.equal(uploadRes.status, 201);
  const { document: licenceDoc } = await uploadRes.json();
  assert.equal(licenceDoc.bucket, 'private_docs');
  assert.equal(licenceDoc.review_status, 'pending_review');
  assert.equal(licenceDoc.scan_status, 'pending_scan');

  // 5. Signed URL: owner allowed (200), actual HTTP fetch succeeds, tampered token fails, invalid/missing IDs handled
  const ownerSigned = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/documents/${licenceDoc.id}/signed-url`,
    { headers: { Cookie: owner.cookie } }
  );
  assert.equal(ownerSigned.status, 200);
  const signedJson = await ownerSigned.json();
  assert.ok(signedJson.signedUrl.includes('token='));
  assert.equal(signedJson.expiresIn, 300);

  // DOC-AUD-02: Actually fetch the returned signed URL and verify PDF content
  const signedFetch = await fetch(signedJson.signedUrl);
  assert.equal(signedFetch.status, 200);
  const fetchedText = await signedFetch.text();
  assert.ok(fetchedText.startsWith('%PDF-1.4'));

  // Tampered signed URL token must be rejected
  const tamperedUrl = `${signedJson.signedUrl}tampered`;
  const tamperedFetch = await fetch(tamperedUrl);
  assert.notEqual(tamperedFetch.status, 200);

  // Invalid and missing document IDs on signed-url endpoint
  const badSignedId = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/documents/not-a-uuid/signed-url`,
    { headers: { Cookie: owner.cookie } }
  );
  assert.equal(badSignedId.status, 400);

  const missingSignedId = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/documents/99999999-9999-4999-8999-999999999999/signed-url`,
    { headers: { Cookie: owner.cookie } }
  );
  assert.equal(missingSignedId.status, 404);

  const outsiderSigned = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/documents/${licenceDoc.id}/signed-url`,
    { headers: { Cookie: outsider.cookie } }
  );
  assert.equal(outsiderSigned.status, 403);

  const reviewerSigned = await fetch(
    `${APP_BASE_URL}/api/v1/admin/documents/${licenceDoc.id}/signed-url`,
    { headers: { Cookie: reviewer.cookie } }
  );
  assert.equal(reviewerSigned.status, 200);

  // 6. support_reviewer CANNOT review (403)
  const revDecision = await fetch(
    `${APP_BASE_URL}/api/v1/admin/documents/${licenceDoc.id}/review`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: reviewer.cookie },
      body: JSON.stringify({ reviewStatus: 'approved' }),
    }
  );
  assert.equal(revDecision.status, 403);

  // 7. Concurrent Super Admin document review -> [200, 409]
  const [r1, r2] = await Promise.all([
    fetch(`${APP_BASE_URL}/api/v1/admin/documents/${licenceDoc.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin1.cookie },
      body: JSON.stringify({ reviewStatus: 'approved' }),
    }),
    fetch(`${APP_BASE_URL}/api/v1/admin/documents/${licenceDoc.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin2.cookie },
      body: JSON.stringify({
        reviewStatus: 'rejected',
        reviewNote: 'Concurrent reject',
      }),
    }),
  ]);
  assert.deepEqual([r1.status, r2.status].sort(), [200, 409]);

  // 8. Private document (licence_scan) CANNOT be promoted -> 403
  const promotePrivate = await fetch(
    `${APP_BASE_URL}/api/v1/admin/documents/${licenceDoc.id}/promote`,
    { method: 'POST', headers: { Cookie: admin1.cookie } }
  );
  assert.equal(promotePrivate.status, 403);

  // 9. Storefront image upload, unscanned promotion rejection (409), clean promotion (201), and revocation (200)
  const imgForm = new FormData();
  imgForm.append('pharmacyId', pharmacyId);
  imgForm.append('docCategory', 'storefront_image_pending');
  imgForm.append(
    'file',
    new File([VALID_PNG], 'storefront.png', { type: 'image/png' })
  );
  const imgUpload = await fetch(
    `${APP_BASE_URL}/api/v1/pharmacy/documents/upload`,
    {
      method: 'POST',
      headers: { Cookie: owner.cookie },
      body: imgForm,
    }
  );
  assert.equal(imgUpload.status, 201);
  const { document: storefrontDoc } = await imgUpload.json();

  const approveImg = await fetch(
    `${APP_BASE_URL}/api/v1/admin/documents/${storefrontDoc.id}/review`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: admin1.cookie },
      body: JSON.stringify({ reviewStatus: 'approved' }),
    }
  );
  assert.equal(approveImg.status, 200);

  // Unscanned file cannot be promoted -> 409 SCAN_REQUIRED
  const promoteUnscanned = await fetch(
    `${APP_BASE_URL}/api/v1/admin/documents/${storefrontDoc.id}/promote`,
    { method: 'POST', headers: { Cookie: admin1.cookie } }
  );
  assert.equal(promoteUnscanned.status, 409);

  // Mark clean (simulating scanner completion) -> promotion succeeds (201)
  await admin
    .from('documents')
    .update({ scan_status: 'clean' })
    .eq('id', storefrontDoc.id);

  const promoteClean = await fetch(
    `${APP_BASE_URL}/api/v1/admin/documents/${storefrontDoc.id}/promote`,
    { method: 'POST', headers: { Cookie: admin1.cookie } }
  );
  assert.equal(promoteClean.status, 201);
  const { publicDocId } = await promoteClean.json();
  assert.ok(publicDocId);

  const { data: pubDocRow } = await admin
    .from('documents')
    .select('object_path')
    .eq('id', publicDocId)
    .single();
  assert.ok(pubDocRow?.object_path);

  // Direct public Storage URL must be denied even before revocation (public_media is private)
  const directStorageUrl = `${LOCAL_SUPABASE_URL}/storage/v1/object/public/public_media/${pubDocRow.object_path}`;
  const directBeforeFetch = await fetch(directStorageUrl);
  assert.notEqual(directBeforeFetch.status, 200);

  // Ineligible pharmacy (draft) -> controlled delivery denies with 404
  const controlledUrl = `${APP_BASE_URL}/api/v1/public/documents/${publicDocId}`;
  const draftDelivery = await fetch(controlledUrl);
  assert.equal(draftDelivery.status, 404);

  // Transition pharmacy to approved_active -> controlled delivery serves image with no-store headers
  await admin
    .from('pharmacies')
    .update({ status: 'approved_active' })
    .eq('id', pharmacyId);

  const activeDelivery = await fetch(controlledUrl);
  assert.equal(activeDelivery.status, 200);
  assert.equal(activeDelivery.headers.get('content-type'), 'image/png');
  assert.equal(
    activeDelivery.headers.get('cache-control'),
    'no-store, private, no-cache, max-age=0'
  );
  assert.equal(activeDelivery.headers.get('pragma'), 'no-cache');
  assert.equal(activeDelivery.headers.get('expires'), '0');
  assert.equal(activeDelivery.headers.get('x-content-type-options'), 'nosniff');
  const activeBytes = new Uint8Array(await activeDelivery.arrayBuffer());
  assert.equal(activeBytes.byteLength, VALID_PNG.byteLength);

  const headDelivery = await fetch(controlledUrl, { method: 'HEAD' });
  assert.equal(headDelivery.status, 200);
  assert.equal(
    headDelivery.headers.get('cache-control'),
    'no-store, private, no-cache, max-age=0'
  );

  // Private, pending, and invalid IDs are denied with 404
  assert.equal(
    (await fetch(`${APP_BASE_URL}/api/v1/public/documents/${licenceDoc.id}`))
      .status,
    404
  );
  assert.equal(
    (await fetch(`${APP_BASE_URL}/api/v1/public/documents/${storefrontDoc.id}`))
      .status,
    404
  );
  assert.equal(
    (await fetch(`${APP_BASE_URL}/api/v1/public/documents/not-a-uuid`)).status,
    404
  );

  // Verify public_pharmacy_profiles omits storefront_image_path and exposes storefront_image_doc_id
  const { data: pubProf } = await admin
    .from('public_pharmacy_profiles')
    .select('storefront_image_path, storefront_image_doc_id')
    .eq('id', pharmacyId)
    .single();
  assert.equal(pubProf?.storefront_image_path, null);
  assert.equal(pubProf?.storefront_image_doc_id, publicDocId);

  // REV-AUD-02: Negative-state checks (expired, rejected, infected, scan_unavailable)
  const negativeStateMutations = [
    {
      label: 'expired',
      patch: { expires_on: '2020-01-01' },
      restore: { expires_on: null },
    },
    {
      label: 'rejected',
      patch: { review_status: 'rejected' },
      restore: { review_status: 'approved' },
    },
    {
      label: 'infected',
      patch: { scan_status: 'infected' },
      restore: { scan_status: 'clean' },
    },
    {
      label: 'scan_unavailable',
      patch: { scan_status: 'scan_unavailable' },
      restore: { scan_status: 'clean' },
    },
  ];

  for (const stateCase of negativeStateMutations) {
    const { error: mutErr } = await admin
      .from('documents')
      .update(stateCase.patch)
      .eq('id', publicDocId);
    assert.equal(mutErr, null, `Failed mutating state for ${stateCase.label}`);

    const getDenial = await fetch(controlledUrl);
    assert.equal(
      getDenial.status,
      404,
      `Expected 404 GET for ${stateCase.label}`
    );
    assert.equal((await getDenial.arrayBuffer()).byteLength, 0);

    const headDenial = await fetch(controlledUrl, { method: 'HEAD' });
    assert.equal(
      headDenial.status,
      404,
      `Expected 404 HEAD for ${stateCase.label}`
    );

    const rangeDenial = await fetch(controlledUrl, {
      headers: { Range: 'bytes=0-3' },
    });
    assert.equal(
      rangeDenial.status,
      404,
      `Expected 404 Range for ${stateCase.label}`
    );
    assert.equal((await rangeDenial.arrayBuffer()).byteLength, 0);

    const { error: restErr } = await admin
      .from('documents')
      .update(stateCase.restore)
      .eq('id', publicDocId);
    assert.equal(
      restErr,
      null,
      `Failed restoring state for ${stateCase.label}`
    );
  }

  // Confirm eligible approved+clean document still serves 200 after negative-state checks
  assert.equal((await fetch(controlledUrl)).status, 200);

  // CRITICAL IMMEDIATE REVOCATION TEST (Simulated Storage Deletion Failure):
  // Run Phase 1 RPC only (storage_deleted_at stays NULL, blob still in Storage)
  const { error: beginErr } = await admin.rpc(
    'begin_revoke_promoted_document_atomic',
    {
      p_public_doc_id: publicDocId,
      p_admin_user_id: admin1.userId,
      p_reason: 'Simulated storage failure during revocation.',
      p_ip_hash: 'test-hash',
    }
  );
  assert.equal(beginErr, null);

  // Controlled delivery (GET, HEAD, Range) AND direct Storage URL MUST ALL be denied immediately!
  assert.equal((await fetch(controlledUrl)).status, 404);
  assert.equal((await fetch(controlledUrl, { method: 'HEAD' })).status, 404);
  assert.equal(
    (await fetch(controlledUrl, { headers: { Range: 'bytes=0-3' } })).status,
    404
  );
  assert.notEqual((await fetch(directStorageUrl)).status, 200);

  // Retry via DELETE /promote completes Storage deletion and finalizes audit
  const retryRevoke = await fetch(
    `${APP_BASE_URL}/api/v1/admin/documents/${publicDocId}/promote`,
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Cookie: admin2.cookie },
      body: JSON.stringify({ reason: 'Retry completing revocation.' }),
    }
  );
  assert.equal(retryRevoke.status, 200);

  // Repeated revocation after completion -> 409
  const repeatRevoke = await fetch(
    `${APP_BASE_URL}/api/v1/admin/documents/${publicDocId}/promote`,
    {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Cookie: admin1.cookie },
      body: JSON.stringify({ reason: 'Repeated revocation check.' }),
    }
  );
  assert.equal(repeatRevoke.status, 409);

  // Verify DB state and that public_media URL & controlled delivery remain denied
  const { data: revokedDoc } = await admin
    .from('documents')
    .select('review_status, is_deleted, storage_deleted_at')
    .eq('id', publicDocId)
    .single();
  assert.equal(revokedDoc?.review_status, 'revoked');
  assert.equal(revokedDoc?.is_deleted, true);
  assert.ok(revokedDoc?.storage_deleted_at);

  const { data: pharmAfterRevoke } = await admin
    .from('pharmacies')
    .select('storefront_image_doc_id')
    .eq('id', pharmacyId)
    .single();
  assert.equal(pharmAfterRevoke?.storefront_image_doc_id, null);

  assert.equal((await fetch(controlledUrl)).status, 404);
  assert.notEqual((await fetch(directStorageUrl)).status, 200);

  // Verify deleting a private_docs object invalidates previously issued signed URL retrieval
  await admin.storage.from('private_docs').remove([licenceDoc.object_path]);
  const deletedPrivateFetch = await fetch(signedJson.signedUrl);
  assert.notEqual(deletedPrivateFetch.status, 200);
});
