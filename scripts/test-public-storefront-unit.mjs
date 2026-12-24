import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET } from '../src/app/api/v1/public/storefront/route.ts';
import {
  getConfiguredStorefront,
  mapStorefrontRowToPublicResponse,
} from '../src/services/public/storefront.service.ts';
import { getClientPharmacySlug } from '../src/lib/env.server.ts';
import {
  createLocalDevRateLimiter,
  enforceAuthRateLimit,
} from '../src/lib/security/rate-limit.ts';

function makeRpcRow(overrides = {}) {
  return {
    slug: 'aarogya-pharmacy-demo',
    display_name: 'Aarogya Pharmacy',
    pharmacy_type: 'retail',
    status: 'approved_active',
    address_line: 'Shop 12, Demo Market, Gomti Nagar',
    district: 'Lucknow',
    city: 'Lucknow',
    pincode: '226010',
    public_phone: '0000000000',
    public_email: 'demo@example.invalid',
    operating_hours: { daily: '9 AM–9 PM' },
    description: 'Single-pharmacy storefront.',
    storefront_image_doc_id: '11111111-1111-4111-8111-111111111111',
    last_stock_published_at: '2026-12-24T09:00:00Z',
    licences: [],
    pharmacists: [],
    stock_enabled: true, // Service must still enforce stockEnabled: false in this phase
    ...overrides,
  };
}

test('getConfiguredStorefront returns allowlisted storefront and forces stock disabled / no pharmacist photos', async () => {
  const result = await getConfiguredStorefront({
    getClientSlug: () => 'aarogya-pharmacy-demo',
    async fetchStorefrontRows() {
      return [
        makeRpcRow({
          pharmacists: [
            {
              fullName: 'Dr. Demo Pharmacist',
              qualification: 'B.Pharm',
              uppcRegistrationNo: 'UPPC-DEMO',
              assignmentRole: 'in_charge',
              dutyTimings: '9 AM–9 PM',
              photoUrl: 'https://should-be-stripped.example/photo.png',
            },
          ],
        }),
      ];
    },
  });

  assert.equal(result.slug, 'aarogya-pharmacy-demo');
  assert.equal(result.displayName, 'Aarogya Pharmacy');
  assert.equal(
    result.storefrontImageUrl,
    '/api/v1/public/documents/11111111-1111-4111-8111-111111111111'
  );
  assert.equal(result.stockEnabled, false);
  assert.deepEqual(result.stock, []);
  assert.equal(result.stockDisclaimer, null);
  assert.equal(result.pharmacists.length, 1);
  assert.equal('photoUrl' in result.pharmacists[0], false);
  assert.equal('id' in result, false);
  assert.equal('legalName' in result, false);
});

test('getConfiguredStorefront fails closed on missing config, zero rows, multiple rows, and slug mismatch', async () => {
  const prevSlug = process.env.CLIENT_PHARMACY_SLUG;
  try {
    delete process.env.CLIENT_PHARMACY_SLUG;
    await assert.rejects(
      () =>
        getConfiguredStorefront({
          getClientSlug: getClientPharmacySlug,
          async fetchStorefrontRows() {
            return [makeRpcRow()];
          },
        }),
      (err) => err?.status === 503 && err?.code === 'STOREFRONT_NOT_CONFIGURED'
    );

    process.env.CLIENT_PHARMACY_SLUG = 'bad_slug!';
    await assert.rejects(
      () =>
        getConfiguredStorefront({
          getClientSlug: getClientPharmacySlug,
          async fetchStorefrontRows() {
            return [makeRpcRow()];
          },
        }),
      (err) => err?.status === 503 && err?.code === 'STOREFRONT_NOT_CONFIGURED'
    );
  } finally {
    if (prevSlug === undefined) delete process.env.CLIENT_PHARMACY_SLUG;
    else process.env.CLIENT_PHARMACY_SLUG = prevSlug;
  }

  await assert.rejects(
    () =>
      getConfiguredStorefront({
        getClientSlug: () => 'aarogya-pharmacy-demo',
        async fetchStorefrontRows() {
          return [];
        },
      }),
    (err) => err?.status === 404 && err?.code === 'STOREFRONT_NOT_FOUND'
  );

  await assert.rejects(
    () =>
      getConfiguredStorefront({
        getClientSlug: () => 'aarogya-pharmacy-demo',
        async fetchStorefrontRows() {
          return [makeRpcRow(), makeRpcRow({ slug: 'other-pharmacy' })];
        },
      }),
    (err) =>
      err?.status === 503 && err?.code === 'STOREFRONT_CONFIGURATION_CONFLICT'
  );

  await assert.rejects(
    () =>
      getConfiguredStorefront({
        getClientSlug: () => 'aarogya-pharmacy-demo',
        async fetchStorefrontRows() {
          return [makeRpcRow({ slug: 'other-pharmacy' })];
        },
      }),
    (err) =>
      err?.status === 503 && err?.code === 'STOREFRONT_CONFIGURATION_MISMATCH'
  );
});

test('mapStorefrontRowToPublicResponse redacts suspended and permanently_closed stores and rejects draft', () => {
  for (const status of ['suspended', 'permanently_closed']) {
    const res = mapStorefrontRowToPublicResponse(makeRpcRow({ status }));
    assert.equal(res.status, status);
    assert.equal(res.addressLine, null);
    assert.equal(res.publicPhone, null);
    assert.equal(res.publicEmail, null);
    assert.equal(res.operatingHours, null);
    assert.equal(res.storefrontImageUrl, null);
    assert.deepEqual(res.licences, []);
    assert.deepEqual(res.pharmacists, []);
    assert.equal(res.stockEnabled, false);
  }

  assert.throws(
    () => mapStorefrontRowToPublicResponse(makeRpcRow({ status: 'draft' })),
    (err) => err?.status === 404 && err?.code === 'STOREFRONT_NOT_FOUND'
  );
});

test('GET /api/v1/public/storefront rejects query params, sets no-store & X-Request-Id, and enforces 120/min rate limit', async () => {
  const res400 = await GET(
    new NextRequest('http://127.0.0.1:3000/api/v1/public/storefront?slug=other')
  );
  assert.equal(res400.status, 400);
  assert.equal(
    res400.headers.get('cache-control'),
    'no-store, private, no-cache, max-age=0'
  );
  assert.equal(res400.headers.get('pragma'), 'no-cache');
  assert.equal(res400.headers.get('expires'), '0');
  assert.equal(res400.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(res400.headers.get('x-request-id'));
  const body400 = await res400.json();
  assert.equal(body400.error?.code, 'UNSUPPORTED_FILTER');

  const limiter = createLocalDevRateLimiter();
  for (let i = 0; i < 120; i += 1) {
    const d = await enforceAuthRateLimit(
      'public_storefront',
      '198.51.100.2',
      limiter
    );
    assert.equal(d.allowed, true);
  }
  await assert.rejects(
    () => enforceAuthRateLimit('public_storefront', '198.51.100.2', limiter),
    (err) => err?.status === 429 && err?.code === 'RATE_LIMITED'
  );

  const prevVercelEnv = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV = 'production';
    const res503 = await GET(
      new NextRequest('http://127.0.0.1:3000/api/v1/public/storefront')
    );
    assert.equal(res503.status, 503);
    assert.ok(res503.headers.get('x-request-id'));
    const body503 = await res503.json();
    assert.equal(body503.error?.code, 'RATE_LIMITER_UNAVAILABLE');
  } finally {
    if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevVercelEnv;
  }
});
