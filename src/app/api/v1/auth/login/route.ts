import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { sanitizeRedirectPath } from '@/lib/security/redirect';
import { loginSchema } from '@/lib/validation/auth';
import { recordAuditEvent } from '@/services/audit/audit.service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('login', ipAddress);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.');
    }

    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid login credentials.'
      );
    }

    const { email, password, next } = parsed.data;
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      const isUnconfirmed =
        error?.message?.toLowerCase().includes('email not confirmed') ?? false;

      await recordAuditEvent({
        action: 'auth.login.failed',
        actorRole: 'anonymous',
        entityType: 'auth_session',
        ipAddress,
        summary: {
          reason: isUnconfirmed ? 'email_not_confirmed' : 'invalid_credentials',
        },
      });

      // AUTH-AUD-01: Always return uniform 401 to prevent unconfirmed-account enumeration.
      return errorResponse(
        401,
        'INVALID_CREDENTIALS',
        'Invalid email or password.'
      );
    }

    const { data: profile } = await supabase
      .from('user_profiles')
      .select('status')
      .eq('id', data.user.id)
      .maybeSingle();

    if (!profile || profile.status !== 'active') {
      await supabase.auth.signOut();
      await recordAuditEvent({
        action: 'auth.login.blocked_disabled',
        actorUserId: data.user.id,
        actorRole: 'disabled_user',
        entityType: 'user_profiles',
        entityId: data.user.id,
        ipAddress,
      });

      return errorResponse(
        403,
        'ACCOUNT_DISABLED',
        'This account is disabled. Please contact support.'
      );
    }

    const { data: roles } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', data.user.id);

    const isPlatformAdmin =
      roles?.some(
        (r) => r.role === 'super_admin' || r.role === 'support_reviewer'
      ) ?? false;

    const defaultRedirect = isPlatformAdmin ? '/admin' : '/pharmacy';
    const redirectTo = sanitizeRedirectPath(next, defaultRedirect);

    await recordAuditEvent({
      action: 'auth.login.succeeded',
      actorUserId: data.user.id,
      actorRole: isPlatformAdmin ? 'platform_staff' : 'authenticated',
      entityType: 'auth_session',
      entityId: data.user.id,
      ipAddress,
    });

    return NextResponse.json({ ok: true, redirectTo }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
