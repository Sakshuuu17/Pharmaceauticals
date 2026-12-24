import test from 'node:test';
import assert from 'node:assert/strict';
import {
  requireAnyGlobalRole,
  requireAuthenticatedUser,
  requireGlobalRole,
  requirePharmacyMembership,
  requireVerifiedUser,
} from '../src/lib/auth/guards.ts';
import { ApiError } from '../src/lib/http/errors.ts';

function makeUser(overrides = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'user@pharmasite.local',
    email_confirmed_at: '2026-12-24T00:00:00Z',
    user_metadata: { role: 'super_admin' }, // Forged metadata must be ignored
    ...overrides,
  };
}

function makeProfile(overrides = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    full_name: 'Dr. Demo User',
    phone: null,
    status: 'active',
    created_at: '2026-12-24T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...overrides,
  };
}

test('requireAuthenticatedUser fails closed on unauthenticated or disabled accounts', async () => {
  await assert.rejects(
    () =>
      requireAuthenticatedUser({
        getAuthenticatedProfile: async () => null,
        getGlobalRoles: async () => [],
        getActivePharmacyMemberships: async () => [],
      }),
    (err) => err?.status === 401 && err?.code === 'UNAUTHENTICATED'
  );

  await assert.rejects(
    () =>
      requireAuthenticatedUser({
        getAuthenticatedProfile: async () => {
          throw new ApiError(403, 'ACCOUNT_DISABLED', 'Disabled');
        },
        getGlobalRoles: async () => ['super_admin'],
        getActivePharmacyMemberships: async () => [],
      }),
    (err) => err?.status === 403 && err?.code === 'ACCOUNT_DISABLED'
  );
});

test('requireVerifiedUser rejects unverified email addresses', async () => {
  await assert.rejects(
    () =>
      requireVerifiedUser({
        getAuthenticatedProfile: async () => ({
          user: makeUser({ email_confirmed_at: null }),
          profile: makeProfile(),
        }),
        getGlobalRoles: async () => [],
        getActivePharmacyMemberships: async () => [],
      }),
    (err) => err?.status === 403 && err?.code === 'EMAIL_NOT_VERIFIED'
  );
});

test('requireGlobalRole and requireAnyGlobalRole ignore user_metadata and enforce DB roles', async () => {
  // Forged user_metadata.role='super_admin' with empty user_roles MUST fail
  await assert.rejects(
    () =>
      requireGlobalRole('super_admin', {
        getAuthenticatedProfile: async () => ({
          user: makeUser({ user_metadata: { role: 'super_admin' } }),
          profile: makeProfile(),
        }),
        getGlobalRoles: async () => [],
        getActivePharmacyMemberships: async () => [],
      }),
    (err) => err?.status === 403 && err?.code === 'FORBIDDEN'
  );

  // support_reviewer cannot pass requireGlobalRole('super_admin')
  await assert.rejects(
    () =>
      requireGlobalRole('super_admin', {
        getAuthenticatedProfile: async () => ({
          user: makeUser(),
          profile: makeProfile(),
        }),
        getGlobalRoles: async () => ['support_reviewer'],
        getActivePharmacyMemberships: async () => [],
      }),
    (err) => err?.status === 403 && err?.code === 'FORBIDDEN'
  );

  // support_reviewer passes requireAnyGlobalRole(['super_admin', 'support_reviewer'])
  const reviewerCtx = await requireAnyGlobalRole(
    ['super_admin', 'support_reviewer'],
    {
      getAuthenticatedProfile: async () => ({
        user: makeUser(),
        profile: makeProfile(),
      }),
      getGlobalRoles: async () => ['support_reviewer'],
      getActivePharmacyMemberships: async () => [],
    }
  );
  assert.deepEqual(reviewerCtx.globalRoles, ['support_reviewer']);

  // super_admin passes requireGlobalRole('super_admin')
  const adminCtx = await requireGlobalRole('super_admin', {
    getAuthenticatedProfile: async () => ({
      user: makeUser(),
      profile: makeProfile(),
    }),
    getGlobalRoles: async () => ['super_admin'],
    getActivePharmacyMemberships: async () => [],
  });
  assert.deepEqual(adminCtx.globalRoles, ['super_admin']);
});

test('requirePharmacyMembership enforces tenant isolation, role scope, and multi-pharmacy ambiguity', async () => {
  const pharmA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const pharmB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  const baseDeps = {
    getAuthenticatedProfile: async () => ({
      user: makeUser(),
      profile: makeProfile(),
    }),
    getGlobalRoles: async () => [],
  };

  // 0 active memberships -> 403
  await assert.rejects(
    () =>
      requirePharmacyMembership(['owner'], undefined, {
        ...baseDeps,
        getActivePharmacyMemberships: async () => [],
      }),
    (err) => err?.status === 403 && err?.code === 'FORBIDDEN'
  );

  // 1 active membership -> succeeds
  const singleCtx = await requirePharmacyMembership(
    ['owner', 'admin'],
    undefined,
    {
      ...baseDeps,
      getActivePharmacyMemberships: async () => [
        { pharmacyId: pharmA, memberRole: 'owner' },
      ],
    }
  );
  assert.equal(singleCtx.pharmacyId, pharmA);
  assert.equal(singleCtx.memberRole, 'owner');

  // Cross-tenant pharmacyId -> 403
  await assert.rejects(
    () =>
      requirePharmacyMembership(['owner', 'admin', 'staff'], pharmB, {
        ...baseDeps,
        getActivePharmacyMemberships: async () => [
          { pharmacyId: pharmA, memberRole: 'owner' },
        ],
      }),
    (err) => err?.status === 403 && err?.code === 'FORBIDDEN'
  );

  // Insufficient memberRole -> 403
  await assert.rejects(
    () =>
      requirePharmacyMembership(['owner', 'admin'], pharmA, {
        ...baseDeps,
        getActivePharmacyMemberships: async () => [
          { pharmacyId: pharmA, memberRole: 'staff' },
        ],
      }),
    (err) => err?.status === 403 && err?.code === 'FORBIDDEN'
  );

  // Multiple active memberships without targetPharmacyId -> 403 (no arbitrary selection)
  await assert.rejects(
    () =>
      requirePharmacyMembership(['owner'], undefined, {
        ...baseDeps,
        getActivePharmacyMemberships: async () => [
          { pharmacyId: pharmA, memberRole: 'owner' },
          { pharmacyId: pharmB, memberRole: 'admin' },
        ],
      }),
    (err) => err?.status === 403 && err?.code === 'FORBIDDEN'
  );

  // Multiple active memberships with explicit valid targetPharmacyId -> succeeds
  const multiCtx = await requirePharmacyMembership(['admin'], pharmB, {
    ...baseDeps,
    getActivePharmacyMemberships: async () => [
      { pharmacyId: pharmA, memberRole: 'owner' },
      { pharmacyId: pharmB, memberRole: 'admin' },
    ],
  });
  assert.equal(multiCtx.pharmacyId, pharmB);
  assert.equal(multiCtx.memberRole, 'admin');
});
