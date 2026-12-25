import { ApiError } from '@/lib/http/errors';

export type AuthRateLimitAction =
  | 'register'
  | 'login'
  | 'forgot_password'
  | 'reset_password'
  | 'onboarding_draft'
  | 'onboarding_submit'
  | 'admin_decision'
  | 'profile_update'
  | 'document_upload'
  | 'document_signed_url'
  | 'document_review'
  | 'public_document_delivery'
  | 'public_directory'
  | 'public_storefront'
  | 'account_read'
  | 'account_update'
  | 'pharmacy_read';

export interface RateLimitRule {
  limit: number;
  windowSeconds: number;
}

export const AUTH_RATE_LIMIT_RULES: Record<AuthRateLimitAction, RateLimitRule> =
  {
    register: { limit: 5, windowSeconds: 3600 },
    login: { limit: 10, windowSeconds: 900 },
    forgot_password: { limit: 3, windowSeconds: 3600 },
    reset_password: { limit: 5, windowSeconds: 3600 },
    onboarding_draft: { limit: 10, windowSeconds: 3600 },
    onboarding_submit: { limit: 10, windowSeconds: 3600 },
    admin_decision: { limit: 60, windowSeconds: 3600 },
    profile_update: { limit: 30, windowSeconds: 3600 },
    document_upload: { limit: 20, windowSeconds: 3600 },
    document_signed_url: { limit: 60, windowSeconds: 3600 },
    document_review: { limit: 60, windowSeconds: 3600 },
    public_document_delivery: { limit: 120, windowSeconds: 60 },
    public_directory: { limit: 60, windowSeconds: 60 },
    public_storefront: { limit: 120, windowSeconds: 60 },
    account_read: { limit: 60, windowSeconds: 60 },
    account_update: { limit: 20, windowSeconds: 3600 },
    pharmacy_read: { limit: 60, windowSeconds: 60 },
  };

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetAfterSeconds: number;
}

export interface RateLimiterBackend {
  check(
    key: string,
    limit: number,
    windowSeconds: number
  ): Promise<RateLimitDecision>;
}

/**
 * Local-development-only counter (NOT suitable for production serverless).
 * Production MUST configure a distributed backend (Upstash Redis + Vercel WAF).
 */
export function createLocalDevRateLimiter(): RateLimiterBackend {
  const buckets = new Map<string, { count: number; expiresAt: number }>();

  return {
    async check(
      key: string,
      limit: number,
      windowSeconds: number
    ): Promise<RateLimitDecision> {
      const now = Date.now();
      const existing = buckets.get(key);

      if (!existing || existing.expiresAt <= now) {
        buckets.set(key, {
          count: 1,
          expiresAt: now + windowSeconds * 1000,
        });
        return {
          allowed: true,
          remaining: Math.max(0, limit - 1),
          resetAfterSeconds: windowSeconds,
        };
      }

      if (existing.count >= limit) {
        return {
          allowed: false,
          remaining: 0,
          resetAfterSeconds: Math.max(
            1,
            Math.ceil((existing.expiresAt - now) / 1000)
          ),
        };
      }

      existing.count += 1;
      return {
        allowed: true,
        remaining: Math.max(0, limit - existing.count),
        resetAfterSeconds: Math.max(
          1,
          Math.ceil((existing.expiresAt - now) / 1000)
        ),
      };
    },
  };
}

const localDevLimiter = createLocalDevRateLimiter();

interface UpstashPipelineItem {
  result?: unknown;
  error?: unknown;
}

/**
 * Optional Upstash Redis REST backend using native fetch (no extra package).
 * Active only when UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are set.
 * Fails closed on any HTTP, JSON, pipeline, or Redis command-level error.
 */
export function createUpstashRestRateLimiter(
  fetchImpl: typeof fetch = fetch
): RateLimiterBackend | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    return null;
  }

  return {
    async check(
      key: string,
      limit: number,
      windowSeconds: number
    ): Promise<RateLimitDecision> {
      const pipelineUrl = `${url.replace(/\/$/, '')}/pipeline`;
      const res = await fetchImpl(pipelineUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', key],
          ['EXPIRE', key, windowSeconds, 'NX'],
          ['TTL', key],
        ]),
        cache: 'no-store',
      });

      if (!res.ok) {
        throw new Error(`Upstash rate-limit HTTP ${res.status}`);
      }

      const payload: unknown = await res.json();
      if (!Array.isArray(payload) || payload.length < 3) {
        throw new Error('Invalid Upstash pipeline response.');
      }

      for (let i = 0; i < 3; i += 1) {
        const item = payload[i] as UpstashPipelineItem | null | undefined;
        if (
          !item ||
          typeof item !== 'object' ||
          (item.error !== undefined && item.error !== null)
        ) {
          throw new Error(`Upstash pipeline command ${i} failed.`);
        }
      }

      const incrResult = (payload[0] as UpstashPipelineItem).result;
      const expireResult = (payload[1] as UpstashPipelineItem).result;
      const ttlResult = (payload[2] as UpstashPipelineItem).result;

      if (
        typeof incrResult !== 'number' ||
        !Number.isInteger(incrResult) ||
        incrResult < 1
      ) {
        throw new Error('Invalid Upstash INCR result.');
      }

      if (
        typeof expireResult !== 'number' ||
        (expireResult !== 0 && expireResult !== 1)
      ) {
        throw new Error('Invalid Upstash EXPIRE result.');
      }

      if (
        typeof ttlResult !== 'number' ||
        !Number.isInteger(ttlResult) ||
        ttlResult < 1
      ) {
        throw new Error('Invalid Upstash TTL result.');
      }

      return {
        allowed: incrResult <= limit,
        remaining: Math.max(0, limit - incrResult),
        resetAfterSeconds: ttlResult,
      };
    },
  };
}

function isLocalDevelopmentOrigin(): boolean {
  if (process.env.VERCEL_ENV === 'production') {
    return false;
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? '';
  return (
    process.env.NODE_ENV !== 'production' ||
    siteUrl.startsWith('http://127.0.0.1') ||
    siteUrl.startsWith('http://localhost')
  );
}

/**
 * Enforces rate limiting on authentication and public delivery endpoints.
 * Uses Upstash Redis REST when configured; falls back to local dev counter only
 * on localhost/non-production; fails CLOSED (`503 RATE_LIMITER_UNAVAILABLE`)
 * when no distributed backend is available in production.
 */
export async function enforceAuthRateLimit(
  action: AuthRateLimitAction,
  clientIp: string,
  backend?: RateLimiterBackend
): Promise<RateLimitDecision> {
  const rule = AUTH_RATE_LIMIT_RULES[action];
  const key = `auth:${action}:${clientIp}`;

  const activeBackend =
    backend ??
    createUpstashRestRateLimiter() ??
    (isLocalDevelopmentOrigin() ? localDevLimiter : null);

  if (!activeBackend) {
    throw new ApiError(
      503,
      'RATE_LIMITER_UNAVAILABLE',
      'Authentication rate limiting is temporarily unavailable.'
    );
  }

  let decision: RateLimitDecision;
  try {
    decision = await activeBackend.check(key, rule.limit, rule.windowSeconds);
  } catch {
    throw new ApiError(
      503,
      'RATE_LIMITER_UNAVAILABLE',
      'Authentication rate limiting is temporarily unavailable.'
    );
  }

  if (!decision.allowed) {
    throw new ApiError(
      429,
      'RATE_LIMITED',
      'Too many attempts. Please wait before trying again.'
    );
  }

  return decision;
}
