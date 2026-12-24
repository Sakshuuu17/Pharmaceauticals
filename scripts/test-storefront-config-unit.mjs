import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getPublicEnv } from '../src/lib/env.ts';
import { getClientPharmacySlug, getServerEnv } from '../src/lib/env.server.ts';

test('getClientPharmacySlug accepts valid slug and rejects missing, empty, or malformed slugs with 503', () => {
  const prev = process.env.CLIENT_PHARMACY_SLUG;
  try {
    process.env.CLIENT_PHARMACY_SLUG = '  aarogya-pharmacy-demo  ';
    assert.equal(getClientPharmacySlug(), 'aarogya-pharmacy-demo');

    delete process.env.CLIENT_PHARMACY_SLUG;
    assert.throws(
      () => getClientPharmacySlug(),
      (err) => err?.status === 503 && err?.code === 'STOREFRONT_NOT_CONFIGURED'
    );

    for (const bad of [
      '',
      '   ',
      'ab',
      'Upper-Case',
      'invalid_slug',
      'slug--double',
      '../traversal',
    ]) {
      process.env.CLIENT_PHARMACY_SLUG = bad;
      assert.throws(
        () => getClientPharmacySlug(),
        (err) =>
          err?.status === 503 && err?.code === 'STOREFRONT_NOT_CONFIGURED',
        `Expected 503 for CLIENT_PHARMACY_SLUG=${JSON.stringify(bad)}`
      );
    }
  } finally {
    if (prev === undefined) {
      delete process.env.CLIENT_PHARMACY_SLUG;
    } else {
      process.env.CLIENT_PHARMACY_SLUG = prev;
    }
  }
});

test('server-only guard protects env.server.ts and getPublicEnv never exposes CLIENT_PHARMACY_SLUG', () => {
  const serverEnvSource = fs.readFileSync(
    path.resolve('src/lib/env.server.ts'),
    'utf8'
  );
  assert.match(serverEnvSource, /^import\s+['"]server-only['"];/);

  const prevUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const prevSupa = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const prevSlug = process.env.CLIENT_PHARMACY_SLUG;
  const prevService = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.NEXT_PUBLIC_SITE_URL = 'http://127.0.0.1:3000';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:55321';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-placeholder';
    process.env.CLIENT_PHARMACY_SLUG = 'aarogya-pharmacy-demo';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-placeholder';

    const pub = getPublicEnv();
    assert.equal('CLIENT_PHARMACY_SLUG' in pub, false);

    const srv = getServerEnv();
    assert.equal(srv.SUPABASE_SERVICE_ROLE_KEY, 'service-placeholder');
    assert.equal(srv.CLIENT_PHARMACY_SLUG, 'aarogya-pharmacy-demo');

    delete process.env.CLIENT_PHARMACY_SLUG;
    const srvWithoutSlug = getServerEnv();
    assert.equal(srvWithoutSlug.CLIENT_PHARMACY_SLUG, undefined);
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prevUrl;
    if (prevSupa === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupa;
    if (prevAnon === undefined)
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
    if (prevSlug === undefined) delete process.env.CLIENT_PHARMACY_SLUG;
    else process.env.CLIENT_PHARMACY_SLUG = prevSlug;
    if (prevService === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevService;
  }
});
