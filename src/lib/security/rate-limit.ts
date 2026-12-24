import { ApiError } from '@/lib/http/errors';

export type AuthRateLimitAction =
  'register' | 'login' | 'forgot_password' | 'reset_password';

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
 * Enforces rate limiting on authentication mutations.
 * Fails CLOSED (`503 RATE_LIMITER_UNAVAILABLE`) when no distributed backend
 * is available in non-local deployments or when the backend errors.
 */
export async function enforceAuthRateLimit(
  action: AuthRateLimitAction,
  clientIp: string,
  backend?: RateLimiterBackend
): Promise<RateLimitDecision> {
  const rule = AUTH_RATE_LIMIT_RULES[action];
  const key = `auth:${action}:${clientIp}`;

  const activeBackend =
    backend ?? (isLocalDevelopmentOrigin() ? localDevLimiter : null);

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
