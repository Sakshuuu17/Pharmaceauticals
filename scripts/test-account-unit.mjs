import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import {
  ApiError,
  errorResponse,
  handleApiError,
  methodNotAllowedResponse,
  NO_STORE_SECURITY_HEADERS,
} from '../src/lib/http/errors.ts';
import {
  createLocalDevRateLimiter,
  enforceAuthRateLimit,
} from '../src/lib/security/rate-limit.ts';
import { updateAccountProfileSchema } from '../src/lib/validation/account.ts';
import {
  getAccountContext,
  updateAccountProfile,
} from '../src/services/account/account.service.ts';
import { POST, PUT, DELETE } from '../src/app/api/v1/account/me/route.ts';

test('FND-2F0-02: errorResponse preserves legacy JSON shape when requestId omitted and sets X-Request-Id header', async () => {
  const res = errorResponse(400, 'BAD_REQUEST', 'Invalid input.');
  assert.equal(res.status, 400);
  const headerReqId = res.headers.get('x-request-id');
  assert.ok(headerReqId && headerReqId.length >= 32);
  const body = await res.json();
  assert.deepEqual(Object.keys(body.error), ['code', 'message']);
  assert.equal(body.error.code, 'BAD_REQUEST');
  assert.equal(body.error.message, 'Invalid input.');
});

test('FND-2F0-02: errorResponse and handleApiError include requestId in JSON and header when supplied', async () => {
  const reqId = '11111111-2222-4333-8444-555555555555';
  const res = handleApiError(
    new ApiError(403, 'FORBIDDEN', 'Denied.'),
    reqId,
    NO_STORE_SECURITY_HEADERS
  );
  assert.equal(res.status, 403);
  assert.equal(res.headers.get('x-request-id'), reqId);
  assert.equal(
    res.headers.get('cache-control'),
    'no-store, private, no-cache, max-age=0'
  );
  const body = await res.json();
  assert.deepEqual(body, {
    error: {
      code: 'FORBIDDEN',
      message: 'Denied.',
      requestId: reqId,
    },
  });
});

test('account/me unsupported methods return hardened 405 with Allow: GET, PATCH', async () => {
  for (const handler of [POST, PUT, DELETE]) {
    const res = await handler(
      new NextRequest('http://127.0.0.1/api/v1/account/me')
    );
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'GET, PATCH');
    assert.equal(
      res.headers.get('cache-control'),
      'no-store, private, no-cache, max-age=0'
    );
    assert.ok(res.headers.get('x-request-id'));
    const body = await res.json();
    assert.deepEqual(body, {
      error: {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Method not allowed.',
      },
    });
  }

  const helperRes = methodNotAllowedResponse('GET');
  assert.equal(helperRes.status, 405);
  assert.equal(helperRes.headers.get('allow'), 'GET');
});

test('updateAccountProfileSchema rejects mass assignment and empty payloads', () => {
  for (const forbiddenField of [
    { fullName: 'Valid Name', email: 'hack@example.com' },
    { fullName: 'Valid Name', role: 'super_admin' },
    { fullName: 'Valid Name', globalRoles: ['super_admin'] },
    { fullName: 'Valid Name', status: 'disabled' },
    { fullName: 'Valid Name', id: '00000000-0000-0000-0000-000000000000' },
    { fullName: 'Valid Name', userId: '00000000-0000-0000-0000-000000000000' },
    { fullName: 'Valid Name', extraKey: 'nope' },
  ]) {
    const parsed = updateAccountProfileSchema.safeParse(forbiddenField);
    assert.equal(
      parsed.success,
      false,
      `Expected rejection for ${JSON.stringify(forbiddenField)}`
    );
  }

  assert.equal(updateAccountProfileSchema.safeParse({}).success, false);
  assert.equal(
    updateAccountProfileSchema.safeParse({ fullName: 'A' }).success,
    false
  );
  assert.equal(
    updateAccountProfileSchema.safeParse({
      fullName: 'Dr. Test User',
      phone: '+91 9876543210',
    }).success,
    true
  );
  assert.equal(
    updateAccountProfileSchema.safeParse({ phone: '' }).success,
    true
  );
});

test('getAccountContext supports unverified GET, zero memberships, and multiple memberships', async () => {
  const unverified = await getAccountContext({
    requireAuthenticatedUser: async () => ({
      userId: 'u-1',
      email: 'unverified@example.invalid',
      emailVerified: false,
      fullName: 'Unverified User',
      globalRoles: [],
    }),
    requireVerifiedUser: async () => {
      throw new Error('Should not require verified email for GET');
    },
    getUserProfile: async () => ({
      id: 'u-1',
      full_name: 'Unverified User',
      phone: null,
      status: 'active',
      created_at: '2026-12-24T00:00:00Z',
      updated_at: '2026-12-24T00:00:00Z',
    }),
    getActivePharmacyMemberships: async () => [],
    updateOwnProfile: async () => {
      throw new Error('unused');
    },
    recordAuditEvent: async () => ({ ok: true }),
  });

  assert.equal(unverified.emailVerified, false);
  assert.deepEqual(unverified.memberships, []);

  const multi = await getAccountContext({
    requireAuthenticatedUser: async () => ({
      userId: 'u-2',
      email: 'owner@example.invalid',
      emailVerified: true,
      fullName: 'Owner User',
      globalRoles: ['support_reviewer'],
    }),
    requireVerifiedUser: async () => {
      throw new Error('unused');
    },
    getUserProfile: async () => ({
      id: 'u-2',
      full_name: 'Owner User',
      phone: '9876543210',
      status: 'active',
      created_at: '2026-12-24T00:00:00Z',
      updated_at: '2026-12-24T00:00:00Z',
    }),
    getActivePharmacyMemberships: async () => [
      {
        pharmacyId: 'p-1',
        memberRole: 'owner',
        pharmacyName: 'Pharmacy One',
        pharmacySlug: 'pharmacy-one',
        pharmacyStatus: 'approved_active',
      },
      {
        pharmacyId: 'p-2',
        memberRole: 'admin',
        pharmacyName: 'Pharmacy Two',
        pharmacySlug: 'pharmacy-two',
        pharmacyStatus: 'draft',
      },
    ],
    updateOwnProfile: async () => {
      throw new Error('unused');
    },
    recordAuditEvent: async () => ({ ok: true }),
  });

  assert.equal(multi.memberships.length, 2);
  assert.equal(multi.phone, '9876543210');
});

test('updateAccountProfile requires verified user, updates allowed fields only, and writes audit event', async () => {
  await assert.rejects(
    () =>
      updateAccountProfile({ fullName: 'New Name' }, '127.0.0.1', {
        requireAuthenticatedUser: async () => {
          throw new Error('unused');
        },
        requireVerifiedUser: async () => {
          throw new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Verify email.');
        },
        getUserProfile: async () => null,
        getActivePharmacyMemberships: async () => [],
        updateOwnProfile: async () => {
          throw new Error('unused');
        },
        recordAuditEvent: async () => ({ ok: true }),
      }),
    (err) => err?.status === 403 && err?.code === 'EMAIL_NOT_VERIFIED'
  );

  let capturedPayload = null;
  let capturedAudit = null;
  const result = await updateAccountProfile(
    { fullName: 'Updated Name', phone: '' },
    '127.0.0.1',
    {
      requireAuthenticatedUser: async () => {
        throw new Error('unused');
      },
      requireVerifiedUser: async () => ({
        userId: 'u-1',
        email: 'user@example.invalid',
        emailVerified: true,
        fullName: 'Old Name',
        globalRoles: [],
      }),
      getUserProfile: async () => null,
      getActivePharmacyMemberships: async () => [],
      updateOwnProfile: async (_userId, payload) => {
        capturedPayload = payload;
        return {
          id: 'u-1',
          full_name: payload.full_name ?? 'Old Name',
          phone: payload.phone ?? null,
          updated_at: '2026-12-24T12:00:00Z',
        };
      },
      recordAuditEvent: async (input) => {
        capturedAudit = input;
        return { ok: true };
      },
    }
  );

  assert.deepEqual(capturedPayload, { full_name: 'Updated Name', phone: null });
  assert.equal(capturedAudit?.action, 'account.profile_updated');
  assert.equal(capturedAudit?.actorUserId, 'u-1');
  assert.deepEqual(result, {
    ok: true,
    profile: {
      userId: 'u-1',
      fullName: 'Updated Name',
      phone: null,
      updatedAt: '2026-12-24T12:00:00Z',
    },
  });
});

test('account_read/account_update rate limiters enforce limits and fail closed in production', async () => {
  const limiter = createLocalDevRateLimiter();
  for (let i = 0; i < 60; i++) {
    await enforceAuthRateLimit('account_read', '198.51.100.1', limiter);
  }
  await assert.rejects(
    () => enforceAuthRateLimit('account_read', '198.51.100.1', limiter),
    (err) => err?.status === 429 && err?.code === 'RATE_LIMITED'
  );

  const prevVercelEnv = process.env.VERCEL_ENV;
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  try {
    process.env.VERCEL_ENV = 'production';
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    await assert.rejects(
      () => enforceAuthRateLimit('account_update', '198.51.100.2'),
      (err) => err?.status === 503 && err?.code === 'RATE_LIMITER_UNAVAILABLE'
    );
  } finally {
    if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevVercelEnv;
    if (prevUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
  }
});
