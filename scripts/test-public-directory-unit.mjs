import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET } from '../src/app/api/v1/public/pharmacies/route.ts';
import {
  createLocalDevRateLimiter,
  enforceAuthRateLimit,
} from '../src/lib/security/rate-limit.ts';

test('GET /api/v1/public/pharmacies returns 410 ENDPOINT_RETIRED with no-store & X-Request-Id headers and zero records', async () => {
  for (const url of [
    'http://127.0.0.1:3000/api/v1/public/pharmacies',
    'http://127.0.0.1:3000/api/v1/public/pharmacies?q=Awadh&district=Lucknow',
  ]) {
    const res = await GET(new NextRequest(url));
    assert.equal(res.status, 410);
    assert.equal(
      res.headers.get('cache-control'),
      'no-store, private, no-cache, max-age=0'
    );
    assert.equal(res.headers.get('pragma'), 'no-cache');
    assert.equal(res.headers.get('expires'), '0');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(res.headers.get('x-request-id'));
    const body = await res.json();
    assert.equal(body.error?.code, 'ENDPOINT_RETIRED');
    assert.equal('items' in body, false);
    assert.equal('pagination' in body, false);
  }
});

test('GET /api/v1/public/pharmacies enforces rate limiting and fails closed in production without Upstash', async () => {
  const limiter = createLocalDevRateLimiter();
  for (let i = 0; i < 60; i += 1) {
    const d = await enforceAuthRateLimit(
      'public_directory',
      '198.51.100.1',
      limiter
    );
    assert.equal(d.allowed, true);
  }
  await assert.rejects(
    () => enforceAuthRateLimit('public_directory', '198.51.100.1', limiter),
    (err) => err?.status === 429 && err?.code === 'RATE_LIMITED'
  );

  const prevVercelEnv = process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV = 'production';
    const res503 = await GET(
      new NextRequest('http://127.0.0.1:3000/api/v1/public/pharmacies')
    );
    assert.equal(res503.status, 503);
    assert.equal(
      res503.headers.get('cache-control'),
      'no-store, private, no-cache, max-age=0'
    );
    assert.ok(res503.headers.get('x-request-id'));
    const body503 = await res503.json();
    assert.equal(body503.error?.code, 'RATE_LIMITER_UNAVAILABLE');
  } finally {
    if (prevVercelEnv === undefined) {
      delete process.env.VERCEL_ENV;
    } else {
      process.env.VERCEL_ENV = prevVercelEnv;
    }
  }
});
