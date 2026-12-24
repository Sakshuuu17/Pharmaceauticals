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

  // Unsupported HTTP method (POST) is rejected with 405
  const postRes = await fetch(`${APP_BASE_URL}/api/v1/public/pharmacies`, {
    method: 'POST',
  });
  assert.equal(postRes.status, 405);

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
