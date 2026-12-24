import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getPublicEnv } from '@/lib/env';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { forgotPasswordSchema } from '@/lib/validation/auth';
import { recordAuditEvent } from '@/services/audit/audit.service';

export const dynamic = 'force-dynamic';

const GENERIC_RECOVERY_MESSAGE =
  'If an account exists for that email address, a password reset link has been sent.';

export async function POST(request: NextRequest) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('forgot_password', ipAddress);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.');
    }

    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Please enter a valid email address.'
      );
    }

    const { email } = parsed.data;
    const env = getPublicEnv();
    const supabase = await createSupabaseServerClient();

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/reset-password`,
    });

    await recordAuditEvent({
      action: 'auth.password_recovery.requested',
      actorRole: 'anonymous',
      entityType: 'auth_recovery',
      ipAddress,
      summary: {
        providerAccepted: !error,
      },
    });

    // Always return generic 200 to prevent account enumeration.
    return NextResponse.json(
      { ok: true, message: GENERIC_RECOVERY_MESSAGE },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
