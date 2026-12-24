import test from 'node:test';
import assert from 'node:assert/strict';

const APP_BASE_URL = process.env.TEST_APP_BASE_URL ?? 'http://127.0.0.1:3098';

test('Phase 2F.1.2.5.4: Retired public directory returns 410 ENDPOINT_RETIRED with zero pharmacy records', async () => {
  for (const qs of ['', '?q=Awadh&district=Lucknow&page=1&pageSize=20']) {
    const res = await fetch(`${APP_BASE_URL}/api/v1/public/pharmacies${qs}`);
    assert.equal(res.status, 410);
    assert.equal(
      res.headers.get('cache-control'),
      'no-store, private, no-cache, max-age=0'
    );
    assert.ok(res.headers.get('x-request-id'));
    const body = await res.json();
    assert.equal(body.error?.code, 'ENDPOINT_RETIRED');
    assert.equal('items' in body, false);
    assert.equal('pagination' in body, false);
  }

  // Unsupported HTTP methods (POST, PUT, PATCH, DELETE) return hardened 405
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const methodRes = await fetch(`${APP_BASE_URL}/api/v1/public/pharmacies`, {
      method,
    });
    assert.equal(methodRes.status, 405, `Expected 405 for ${method}`);
    assert.equal(
      methodRes.headers.get('cache-control'),
      'no-store, private, no-cache, max-age=0'
    );
    assert.equal(methodRes.headers.get('pragma'), 'no-cache');
    assert.equal(methodRes.headers.get('expires'), '0');
    assert.equal(methodRes.headers.get('allow'), 'GET');
    assert.equal(methodRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(methodRes.headers.get('x-frame-options'), 'DENY');
    assert.ok(methodRes.headers.get('x-request-id'));
    const methodBody = await methodRes.json();
    assert.deepEqual(Object.keys(methodBody), ['error']);
    assert.equal(methodBody.error?.code, 'METHOD_NOT_ALLOWED');
    assert.equal(typeof methodBody.error?.message, 'string');
  }

  // Rate limit enforcement still applies on retired endpoint (60/min/IP -> 429)
  let hit429 = false;
  for (let i = 0; i < 65; i += 1) {
    const r = await fetch(`${APP_BASE_URL}/api/v1/public/pharmacies`);
    if (r.status === 429) {
      hit429 = true;
      assert.equal((await r.json()).error?.code, 'RATE_LIMITED');
      break;
    }
  }
  assert.equal(hit429, true, 'Expected 429 RATE_LIMITED after 60 req/min');
});
