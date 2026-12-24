import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeRedirectPath } from '../src/lib/security/redirect.ts';
import { getTrustedClientIp } from '../src/lib/security/client-ip.ts';
import {
  createLocalDevRateLimiter,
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
