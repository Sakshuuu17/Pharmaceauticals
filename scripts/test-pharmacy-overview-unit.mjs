import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import {
  createLocalDevRateLimiter,
  enforceAuthRateLimit,
} from '../src/lib/security/rate-limit.ts';
import {
  parsePharmacyApplicationsQuery,
  parsePharmacyOverviewQuery,
} from '../src/lib/validation/pharmacy-overview.ts';
import {
  getPharmacyOverview,
  listPharmacyApplications,
} from '../src/services/pharmacy/overview.service.ts';
import {
  POST as overviewPost,
  PUT as overviewPut,
  PATCH as overviewPatch,
  DELETE as overviewDelete,
} from '../src/app/api/v1/pharmacy/overview/route.ts';
import {
  POST as appsPost,
  PUT as appsPut,
  PATCH as appsPatch,
  DELETE as appsDelete,
} from '../src/app/api/v1/pharmacy/applications/route.ts';

const VALID_PHARMACY_ID = '11111111-1111-4111-8111-111111111111';

test('parsePharmacyOverviewQuery & parsePharmacyApplicationsQuery validate inputs strictly', () => {
  assert.deepEqual(parsePharmacyOverviewQuery(new URLSearchParams()), {});
  assert.deepEqual(
    parsePharmacyOverviewQuery(
      new URLSearchParams(`pharmacyId=${VALID_PHARMACY_ID}`)
    ),
    { pharmacyId: VALID_PHARMACY_ID }
  );

  assert.throws(
    () => parsePharmacyOverviewQuery(new URLSearchParams('pharmacyId=bad')),
    (err) => err?.status === 400 && err?.code === 'INVALID_ID'
  );
  assert.throws(
    () => parsePharmacyOverviewQuery(new URLSearchParams('extra=1')),
    (err) => err?.status === 400 && err?.code === 'UNSUPPORTED_FILTER'
  );

  const appsQuery = parsePharmacyApplicationsQuery(
    new URLSearchParams(
      `pharmacyId=${VALID_PHARMACY_ID}&status=pending_review&page=2&pageSize=10`
    )
  );
  assert.deepEqual(appsQuery, {
    pharmacyId: VALID_PHARMACY_ID,
    status: 'pending_review',
    page: 2,
    pageSize: 10,
  });

  assert.throws(
    () => parsePharmacyApplicationsQuery(new URLSearchParams('status=bogus')),
    (err) => err?.status === 400 && err?.code === 'INVALID_STATUS_FILTER'
  );
  assert.throws(
    () => parsePharmacyApplicationsQuery(new URLSearchParams('pageSize=51')),
    (err) => err?.status === 400 && err?.code === 'VALIDATION_ERROR'
  );
  assert.throws(
    () => parsePharmacyApplicationsQuery(new URLSearchParams('page=0')),
    (err) => err?.status === 400 && err?.code === 'VALIDATION_ERROR'
  );
  assert.throws(
    () => parsePharmacyApplicationsQuery(new URLSearchParams('foo=bar')),
    (err) => err?.status === 400 && err?.code === 'UNSUPPORTED_FILTER'
  );
});

test('getPharmacyOverview returns allowlisted data and omits private document IDs/paths', async () => {
  const ctx = {
    userId: 'u-1',
    email: 'owner@example.invalid',
    emailVerified: true,
    fullName: 'Owner',
    globalRoles: [],
    pharmacyId: VALID_PHARMACY_ID,
    memberRole: 'owner',
  };

  const result = await getPharmacyOverview(ctx, {
    fetchOverviewData: async () => ({
      pharmacy: {
        id: VALID_PHARMACY_ID,
        slug: 'demo-pharmacy',
        legal_name: 'Demo Legal Name',
        display_name: 'Demo Pharmacy',
        pharmacy_type: 'retail',
        status: 'approved_active',
        address_line: '12 Market Rd',
        public_phone: '9876543210',
        public_email: null,
        description: 'Trusted local pharmacy',
        operating_hours: {
          monday: { open: '09:00', close: '21:00', closed: false },
        },
        storefront_image_doc_id: '22222222-2222-4222-8222-222222222222',
        last_stock_published_at: null,
        updated_at: '2026-12-24T10:00:00Z',
      },
      documentsCount: 4,
      licenceStatuses: ['verified', 'pending'],
      pharmacistStatuses: ['verified', 'rejected'],
      applicationsTotal: 2,
      applicationsPendingReview: 1,
      latestApplication: {
        id: '33333333-3333-4333-8333-333333333333',
        application_type: 'initial_onboarding',
        status: 'approved_active',
        submitted_at: '2026-12-24T08:00:00Z',
        reviewed_at: '2026-12-24T09:00:00Z',
        decision_note: 'Approved',
      },
    }),
    fetchApplications: async () => ({ rows: [], total: 0 }),
  });

  assert.equal(result.pharmacy.hasStorefrontImage, true);
  assert.equal('storefront_image_doc_id' in result.pharmacy, false);
  assert.equal(result.profileCompletion.percentage, 100);
  assert.deepEqual(result.counts, {
    documents: 4,
    licences: { total: 2, verified: 1, pending: 1 },
    pharmacists: { total: 2, verified: 1, pending: 0 },
    applications: { total: 2, pendingReview: 1 },
  });
  assert.equal(result.latestApplication?.decisionNote, 'Approved');
  assert.equal('submitted_by' in (result.latestApplication ?? {}), false);
});

test('listPharmacyApplications returns canonical pagination and omits reviewer/payload fields', async () => {
  const ctx = {
    userId: 'u-1',
    email: 'owner@example.invalid',
    emailVerified: true,
    fullName: 'Owner',
    globalRoles: [],
    pharmacyId: VALID_PHARMACY_ID,
    memberRole: 'admin',
  };

  const empty = await listPharmacyApplications(
    ctx,
    { page: 1, pageSize: 20 },
    {
      fetchOverviewData: async () => {
        throw new Error('unused');
      },
      fetchApplications: async () => ({ rows: [], total: 0 }),
    }
  );
  assert.deepEqual(empty, {
    items: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 },
  });

  const paged = await listPharmacyApplications(
    ctx,
    { page: 2, pageSize: 2 },
    {
      fetchOverviewData: async () => {
        throw new Error('unused');
      },
      fetchApplications: async () => ({
        rows: [
          {
            id: '44444444-4444-4444-8444-444444444444',
            pharmacy_id: VALID_PHARMACY_ID,
            application_type: 'initial_onboarding',
            status: 'pending_review',
            submitted_at: '2026-12-24T08:00:00Z',
            reviewed_at: null,
            decision_note: null,
          },
        ],
        total: 5,
      }),
    }
  );
  assert.equal(paged.pagination.totalPages, 3);
  assert.equal(paged.items.length, 1);
  assert.equal('submitted_by' in paged.items[0], false);
  assert.equal('reviewed_by' in paged.items[0], false);
  assert.equal('payload_snapshot' in paged.items[0], false);
});

test('overview and applications endpoints return hardened 405 on unsupported methods', async () => {
  for (const handler of [
    overviewPost,
    overviewPut,
    overviewPatch,
    overviewDelete,
    appsPost,
    appsPut,
    appsPatch,
    appsDelete,
  ]) {
    const res = await handler(
      new NextRequest('http://127.0.0.1/api/v1/pharmacy/overview')
    );
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'GET');
    assert.equal(
      res.headers.get('cache-control'),
      'no-store, private, no-cache, max-age=0'
    );
    assert.ok(res.headers.get('x-request-id'));
  }
});

test('pharmacy_read rate limiter enforces 60/min and fails closed in production', async () => {
  const limiter = createLocalDevRateLimiter();
  for (let i = 0; i < 60; i++) {
    await enforceAuthRateLimit('pharmacy_read', '198.51.100.10', limiter);
  }
  await assert.rejects(
    () => enforceAuthRateLimit('pharmacy_read', '198.51.100.10', limiter),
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
      () => enforceAuthRateLimit('pharmacy_read', '198.51.100.11'),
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
