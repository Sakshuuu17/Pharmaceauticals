/**
 * Trusted client-IP extraction for rate limiting and audit IP hashing.
 *
 * SECURITY:
 * - In Vercel production (`VERCEL === '1'`), prefer `x-vercel-forwarded-for`
 *   (overwritten by Vercel Edge) or `x-real-ip` rather than trusting arbitrary
 *   client-supplied `x-forwarded-for` chains.
 * - In local development, falls back to `x-real-ip`, `x-forwarded-for`, or `127.0.0.1`.
 */
export function getTrustedClientIp(headers: Headers): string {
  const isVercel = process.env.VERCEL === '1';

  if (isVercel) {
    const vercelIp = headers
      .get('x-vercel-forwarded-for')
      ?.split(',')[0]
      ?.trim();
    if (vercelIp) {
      return vercelIp;
    }
    const realIp = headers.get('x-real-ip')?.trim();
    if (realIp) {
      return realIp;
    }
    return 'unknown';
  }

  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }

  const forwardedFor = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwardedFor) {
    return forwardedFor;
  }

  return '127.0.0.1';
}
