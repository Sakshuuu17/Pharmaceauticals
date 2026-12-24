import 'server-only';
import { redirect } from 'next/navigation';
import { ApiError } from '@/lib/http/errors';

/**
 * Safe Server Component wrapper for authorization guards (`AUTH-AUD-10`).
 * Redirects `401 UNAUTHENTICATED` to `/login?next=...` and returns a structured
 * `forbiddenMessage` for `403` without causing redirect loops.
 */
export async function runPageGuard<T>(
  fn: () => Promise<T>,
  loginNextPath: string
): Promise<{ ok: true; data: T } | { ok: false; forbiddenMessage: string }> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      redirect(`/login?next=${encodeURIComponent(loginNextPath)}`);
    }
    const message =
      err instanceof ApiError
        ? err.message
        : 'You do not have permission to access this resource.';
    return { ok: false, forbiddenMessage: message };
  }
}
