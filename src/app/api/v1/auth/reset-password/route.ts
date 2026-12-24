import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { requireAuthenticatedUser } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { resetPasswordSchema } from '@/lib/validation/auth';
import { recordAuditEvent } from '@/services/audit/audit.service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('reset_password', ipAddress);

    // Require an active authenticated recovery session and active profile.
    const context = await requireAuthenticatedUser();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.');
    }

    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid password input.'
      );
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.updateUser({
      password: parsed.data.password,
    });

    if (error) {
      return errorResponse(
        400,
        'PASSWORD_UPDATE_FAILED',
        'Unable to update password. Your recovery session may have expired.'
      );
    }

    try {
      await recordAuditEvent({
        action: 'auth.password_reset',
        actorUserId: context.userId,
        actorRole: 'authenticated',
        entityType: 'auth_user',
        entityId: context.userId,
        ipAddress,
        strict: true,
      });
    } finally {
      // Revoke all active sessions even if strict audit logging fails.
      await supabase.auth.signOut({ scope: 'global' });
    }

    return NextResponse.json(
      {
        ok: true,
        message:
          'Your password has been updated. Please sign in with your new password.',
        redirectTo: '/login',
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
