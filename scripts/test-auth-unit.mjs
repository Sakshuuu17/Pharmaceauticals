import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeRedirectPath } from '../src/lib/security/redirect.ts';
import { getTrustedClientIp } from '../src/lib/security/client-ip.ts';
import {
  createLocalDevRateLimiter,
  createUpstashRestRateLimiter,
  enforceAuthRateLimit,
} from '../src/lib/security/rate-limit.ts';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../src/lib/validation/auth.ts';
import { recordAuditEvent } from '../src/services/audit/audit.service.ts';

test('sanitizeRedirectPath allows safe relative paths', () => {
  assert.equal(sanitizeRedirectPath('/pharmacy'), '/pharmacy');
  assert.equal(
    sanitizeRedirectPath('/admin/applications?page=2'),
    '/admin/applications?page=2'
  );
  assert.equal(
    sanitizeRedirectPath('/pharmacies/lucknow-med#stock'),
    '/pharmacies/lucknow-med#stock'
  );
});

test('sanitizeRedirectPath blocks open-redirect payloads', () => {
  assert.equal(sanitizeRedirectPath('https://evil.com'), '/pharmacy');
  assert.equal(sanitizeRedirectPath('http://evil.com/login'), '/pharmacy');
  assert.equal(sanitizeRedirectPath('//evil.com'), '/pharmacy');
  assert.equal(sanitizeRedirectPath('///evil.com'), '/pharmacy');
  assert.equal(sanitizeRedirectPath('/\\evil.com'), '/pharmacy');
  assert.equal(sanitizeRedirectPath('javascript:alert(1)'), '/pharmacy');
  assert.equal(
    sanitizeRedirectPath('/pharmacy\nLocation: https://evil.com'),
    '/pharmacy'
  );
  assert.equal(sanitizeRedirectPath(''), '/pharmacy');
  assert.equal(sanitizeRedirectPath(undefined, '/admin'), '/admin');
});

test('getTrustedClientIp respects Vercel edge headers and local fallback', () => {
  const prevVercel = process.env.VERCEL;
  try {
    process.env.VERCEL = '1';
    const vercelHeaders = new Headers({
      'x-forwarded-for': '198.51.100.99',
      'x-vercel-forwarded-for': '203.0.113.10, 10.0.0.1',
    });
    assert.equal(getTrustedClientIp(vercelHeaders), '203.0.113.10');

    const missingVercelIp = new Headers({
      'x-forwarded-for': '198.51.100.99',
    });
    assert.equal(getTrustedClientIp(missingVercelIp), 'unknown');

    delete process.env.VERCEL;
    const localHeaders = new Headers({ 'x-real-ip': '127.0.0.2' });
    assert.equal(getTrustedClientIp(localHeaders), '127.0.0.2');
    assert.equal(getTrustedClientIp(new Headers()), '127.0.0.1');
  } finally {
    if (prevVercel === undefined) {
      delete process.env.VERCEL;
    } else {
      process.env.VERCEL = prevVercel;
    }
  }
});

test('enforceAuthRateLimit allows within threshold, blocks over threshold, and fails closed on backend error', async () => {
  const limiter = createLocalDevRateLimiter();

  // forgot_password limit is 3
  const d1 = await enforceAuthRateLimit('forgot_password', '10.0.0.1', limiter);
  const d2 = await enforceAuthRateLimit('forgot_password', '10.0.0.1', limiter);
  const d3 = await enforceAuthRateLimit('forgot_password', '10.0.0.1', limiter);
  assert.equal(d1.allowed, true);
  assert.equal(d2.allowed, true);
  assert.equal(d3.allowed, true);

  await assert.rejects(
    () => enforceAuthRateLimit('forgot_password', '10.0.0.1', limiter),
    (err) => err?.status === 429 && err?.code === 'RATE_LIMITED'
  );

  const failingBackend = {
    async check() {
      throw new Error('Redis connection refused');
    },
  };

  await assert.rejects(
    () => enforceAuthRateLimit('login', '10.0.0.1', failingBackend),
    (err) => err?.status === 503 && err?.code === 'RATE_LIMITER_UNAVAILABLE'
  );

  // AUTH-AUD-08: VERCEL_ENV=production must fail closed even if site URL is localhost
  const prevVercelEnv = process.env.VERCEL_ENV;
  const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  try {
    process.env.VERCEL_ENV = 'production';
    process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
    await assert.rejects(
      () => enforceAuthRateLimit('login', '10.0.0.1'),
      (err) => err?.status === 503 && err?.code === 'RATE_LIMITER_UNAVAILABLE'
    );
  } finally {
    if (prevVercelEnv === undefined) {
      delete process.env.VERCEL_ENV;
    } else {
      process.env.VERCEL_ENV = prevVercelEnv;
    }
    if (prevSiteUrl === undefined) {
      delete process.env.NEXT_PUBLIC_SITE_URL;
    } else {
      process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;
    }
  }
});

test('createUpstashRestRateLimiter validates pipeline responses and fails closed on all ambiguous or error results (RL-AUD-01)', async () => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevVercelEnv = process.env.VERCEL_ENV;

  try {
    process.env.VERCEL_ENV = 'production';
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example.invalid';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

    // 1. Valid pipeline succeeds and enforces 120 req / 60s limit
    const okLimiter = createUpstashRestRateLimiter(
      async () =>
        new Response(
          JSON.stringify([{ result: 1 }, { result: 1 }, { result: 60 }]),
          { status: 200 }
        )
    );
    assert.ok(okLimiter);
    const allowed = await enforceAuthRateLimit(
      'public_document_delivery',
      '203.0.113.5',
      okLimiter
    );
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.remaining, 119);
    assert.equal(allowed.resetAfterSeconds, 60);

    // Over-limit INCR (121 > 120) -> 429 RATE_LIMITED
    const overLimiter = createUpstashRestRateLimiter(
      async () =>
        new Response(
          JSON.stringify([{ result: 121 }, { result: 0 }, { result: 42 }]),
          { status: 200 }
        )
    );
    assert.ok(overLimiter);
    await assert.rejects(
      () =>
        enforceAuthRateLimit(
          'public_document_delivery',
          '203.0.113.5',
          overLimiter
        ),
      (err) => err?.status === 429 && err?.code === 'RATE_LIMITED'
    );

    // 2. All failure / ambiguous responses MUST fail closed with 503 RATE_LIMITER_UNAVAILABLE
    const failCases = [
      {
        name: 'HTTP 200 with INCR command error',
        impl: async () =>
          new Response(
            JSON.stringify([
              { error: 'ERR max daily request limit exceeded' },
              { result: 1 },
              { result: 60 },
            ]),
            { status: 200 }
          ),
      },
      {
        name: 'HTTP 200 with EXPIRE command error',
        impl: async () =>
          new Response(
            JSON.stringify([
              { result: 1 },
              { error: 'ERR syntax error' },
              { result: 60 },
            ]),
            { status: 200 }
          ),
      },
      {
        name: 'Missing pipeline result',
        impl: async () => new Response(JSON.stringify([]), { status: 200 }),
      },
      {
        name: 'Missing INCR result',
        impl: async () =>
          new Response(JSON.stringify([{}, { result: 1 }, { result: 60 }]), {
            status: 200,
          }),
      },
      {
        name: 'Malformed JSON',
        impl: async () => new Response('not-json{', { status: 200 }),
      },
      {
        name: 'Invalid result types',
        impl: async () =>
          new Response(
            JSON.stringify([{ result: '1' }, { result: 1 }, { result: 60 }]),
            { status: 200 }
          ),
      },
      {
        name: 'Invalid TTL',
        impl: async () =>
          new Response(
            JSON.stringify([{ result: 1 }, { result: 1 }, { result: -1 }]),
            { status: 200 }
          ),
      },
      {
        name: 'HTTP 500',
        impl: async () => new Response('Internal Error', { status: 500 }),
      },
      {
        name: 'Network failure',
        impl: async () => {
          throw new Error('ECONNREFUSED');
        },
      },
    ];

    for (const fc of failCases) {
      const limiter = createUpstashRestRateLimiter(fc.impl);
      assert.ok(limiter, `Expected limiter for ${fc.name}`);
      await assert.rejects(
        () =>
          enforceAuthRateLimit(
            'public_document_delivery',
            '203.0.113.5',
            limiter
          ),
        (err) =>
          err?.status === 503 && err?.code === 'RATE_LIMITER_UNAVAILABLE',
        `Expected 503 fail-closed for: ${fc.name}`
      );
    }
  } finally {
    if (prevUrl === undefined) {
      delete process.env.UPSTASH_REDIS_REST_URL;
    } else {
      process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    }
    if (prevToken === undefined) {
      delete process.env.UPSTASH_REDIS_REST_TOKEN;
    } else {
      process.env.UPSTASH_REDIS_REST_TOKEN = prevToken;
    }
    if (prevVercelEnv === undefined) {
      delete process.env.VERCEL_ENV;
    } else {
      process.env.VERCEL_ENV = prevVercelEnv;
    }
  }
});

test('Zod auth schemas enforce password policy, confirmation match, and strip unknown role fields', () => {
  const reg = registerSchema.safeParse({
    fullName: 'Dr. Test',
    email: 'test@example.com',
    password: 'StrongPassword#2026!',
    role: 'super_admin',
  });
  assert.equal(reg.success, true);
  assert.equal('role' in reg.data, false);

  const badForgot = forgotPasswordSchema.safeParse({ email: 'not-an-email' });
  assert.equal(badForgot.success, false);

  const mismatch = resetPasswordSchema.safeParse({
    password: 'StrongPassword#2026!',
    confirmPassword: 'OtherPassword#2026!',
  });
  assert.equal(mismatch.success, false);

  const shortPass = resetPasswordSchema.safeParse({
    password: 'short',
    confirmPassword: 'short',
  });
  assert.equal(shortPass.success, false);

  const validLogin = loginSchema.safeParse({
    email: 'user@example.com',
    password: 'x',
  });
  assert.equal(validLogin.success, true);
});

test('recordAuditEvent detects audit_logs insert errors and throws in strict mode (AUTH-AUD-02)', async () => {
  const okClient = {
    from() {
      return {
        async insert() {
          return { error: null };
        },
      };
    },
  };
  const okResult = await recordAuditEvent(
    {
      action: 'auth.login.succeeded',
      actorRole: 'authenticated',
      entityType: 'auth_session',
    },
    okClient
  );
  assert.equal(okResult.ok, true);

  const failingClient = {
    from() {
      return {
        async insert() {
          return { error: { code: '42501', message: 'permission denied' } };
        },
      };
    },
  };
  const nonStrictResult = await recordAuditEvent(
    {
      action: 'auth.login.failed',
      actorRole: 'anonymous',
      entityType: 'auth_session',
      strict: false,
    },
    failingClient
  );
  assert.equal(nonStrictResult.ok, false);
  assert.equal(nonStrictResult.errorCode, '42501');

  await assert.rejects(
    () =>
      recordAuditEvent(
        {
          action: 'auth.password_reset',
          actorRole: 'authenticated',
          entityType: 'auth_user',
          strict: true,
        },
        failingClient
      ),
    (err) => err?.status === 500 && err?.code === 'AUDIT_LOG_FAILED'
  );
});
