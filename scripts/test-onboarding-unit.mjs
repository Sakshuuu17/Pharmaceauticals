import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertOnboardingTransition,
  isDraftEditableStatus,
} from '../src/lib/pharmacy/onboarding-state.ts';
import {
  adminDecisionSchema,
  createDraftSchema,
  submitApplicationSchema,
} from '../src/lib/validation/onboarding.ts';
import {
  computeProfileCompletion,
  reverificationRequestSchema,
  updateProfileSchema,
} from '../src/lib/validation/profile.ts';

test('assertOnboardingTransition permits valid transitions and blocks invalid ones', () => {
  assert.doesNotThrow(() =>
    assertOnboardingTransition('draft', 'pending_review', 'applicant')
  );
  assert.doesNotThrow(() =>
    assertOnboardingTransition(
      'needs_correction',
      'pending_review',
      'applicant'
    )
  );
  assert.doesNotThrow(() =>
    assertOnboardingTransition(
      'pending_review',
      'approved_active',
      'super_admin'
    )
  );
  assert.doesNotThrow(() =>
    assertOnboardingTransition(
      'pending_review',
      'needs_correction',
      'super_admin'
    )
  );
  assert.doesNotThrow(() =>
    assertOnboardingTransition('pending_review', 'rejected', 'super_admin')
  );

  // Applicant cannot self-approve
  assert.throws(
    () => assertOnboardingTransition('draft', 'approved_active', 'applicant'),
    (err) => err?.status === 409 && err?.code === 'INVALID_STATUS_TRANSITION'
  );

  // Repeated submission when already pending_review
  assert.throws(
    () =>
      assertOnboardingTransition(
        'pending_review',
        'pending_review',
        'applicant'
      ),
    (err) => err?.status === 409 && err?.code === 'INVALID_STATUS_TRANSITION'
  );

  assert.equal(isDraftEditableStatus('draft'), true);
  assert.equal(isDraftEditableStatus('needs_correction'), true);
  assert.equal(isDraftEditableStatus('pending_review'), false);
  assert.equal(isDraftEditableStatus('approved_active'), false);
});

test('onboarding Zod schemas validate pincode, slug, attestation, and decisionNote', () => {
  const validDraft = createDraftSchema.safeParse({
    legalName: 'Arogya Medical Hall Pvt Ltd',
    displayName: 'Arogya Medical Hall',
    slug: 'arogya-medical-lucknow',
    pharmacyType: 'retail',
    addressLine: '14 Hazratganj Main Road',
    district: 'Lucknow',
    city: 'Lucknow',
    pincode: '226001',
    status: 'approved_active', // stripped
  });
  assert.equal(validDraft.success, true);
  assert.equal('status' in validDraft.data, false);

  const badPincode = createDraftSchema.safeParse({
    legalName: 'Arogya Medical',
    displayName: 'Arogya',
    slug: 'arogya-bad-pin',
    pharmacyType: 'retail',
    addressLine: '14 Hazratganj Main Road',
    district: 'Lucknow',
    city: 'Lucknow',
    pincode: '012345',
  });
  assert.equal(badPincode.success, false);

  const unattested = submitApplicationSchema.safeParse({
    pharmacyId: '11111111-1111-4111-8111-111111111111',
    attestationAccepted: false,
  });
  assert.equal(unattested.success, false);

  const rejectWithoutNote = adminDecisionSchema.safeParse({
    decision: 'rejected',
    decisionNote: 'no',
  });
  assert.equal(rejectWithoutNote.success, false);

  const validReject = adminDecisionSchema.safeParse({
    decision: 'rejected',
    decisionNote: 'Incomplete address details provided.',
  });
  assert.equal(validReject.success, true);
});

test('profile Zod schemas and computeProfileCompletion enforce field rules', () => {
  const validProfile = updateProfileSchema.safeParse({
    pharmacyId: '11111111-1111-4111-8111-111111111111',
    displayName: 'Arogya Medical',
    publicPhone: '+91-9876543210',
    publicEmail: 'contact@arogya.local',
    description: 'Community retail pharmacy.',
    legalName: 'Should Be Stripped',
  });
  assert.equal(validProfile.success, true);
  assert.equal('legalName' in validProfile.data, false);

  const validReverify = reverificationRequestSchema.safeParse({
    pharmacyId: '11111111-1111-4111-8111-111111111111',
    legalName: 'Arogya Medical Hall LLP',
    addressLine: '22 Park Road, Hazratganj',
    district: 'Lucknow',
    city: 'Lucknow',
    pincode: '226001',
    reason: 'Legal entity converted to LLP.',
  });
  assert.equal(validReverify.success, true);

  const completion = computeProfileCompletion({
    display_name: 'Arogya Medical',
    address_line: '22 Park Road',
    public_phone: '9876543210',
    public_email: null,
    description: null,
    operating_hours: {},
  });
  assert.equal(completion.percentage, 60);
  assert.deepEqual(completion.missingFields, [
    'Business Hours',
    'Pharmacy Description',
  ]);
});
