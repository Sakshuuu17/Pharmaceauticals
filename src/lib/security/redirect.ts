/**
 * Sanitizes a post-authentication redirect path to prevent open redirects.
 * Only relative paths starting with a single `/` are permitted.
 */
export function sanitizeRedirectPath(
  rawPath: string | null | undefined,
  fallback = '/pharmacy'
): string {
  if (!rawPath || typeof rawPath !== 'string') {
    return fallback;
  }

  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/')) {
    return fallback;
  }

  // Block protocol-relative URLs (`//evil.com`), backslash tricks (`/\evil.com`),
  // and control characters.
  if (
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
