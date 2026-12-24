import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getPublicEnv } from '@/lib/env';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { registerSchema } from '@/lib/validation/auth';
import { recordAuditEvent } from '@/services/audit/audit.service';

export const dynamic = 'force-dynamic';

const GENERIC_REGISTER_MESSAGE =
  'If an account can be created with this email, a verification link has been sent.';

export async function POST(request: NextRequest) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('register', ipAddress);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.');
    }

    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid registration details.'
      );
    }

    const { fullName, email, password } = parsed.data;
    const env = getPublicEnv();
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
        emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/pharmacy`,
      },
    });

    if (error) {
      // Prevent account enumeration for duplicate registration attempts.
      const lowerMsg = error.message.toLowerCase();
      if (lowerMsg.includes('already registered')) {
        await recordAuditEvent({
          action: 'auth.register.duplicate_attempt',
          actorRole: 'anonymous',
          entityType: 'auth_user',
          ipAddress,
        });
        return NextResponse.json(
          { ok: true, message: GENERIC_REGISTER_MESSAGE },
          { status: 201 }
        );
      }

      if (lowerMsg.includes('password')) {
        return errorResponse(
          400,
          'WEAK_PASSWORD',
          'Password does not meet security requirements.'
        );
      }

      return errorResponse(
        400,
        'REGISTRATION_FAILED',
        'Unable to complete registration. Please check your details.'
      );
    }

    const isObfuscatedDuplicate =
      Array.isArray(data.user?.identities) && data.user.identities.length === 0;

    await recordAuditEvent({
      action: isObfuscatedDuplicate
        ? 'auth.register.duplicate_attempt'
        : 'auth.registered',
      actorUserId: isObfuscatedDuplicate ? null : (data.user?.id ?? null),
      actorRole: 'anonymous',
      entityType: 'user_profiles',
      entityId: isObfuscatedDuplicate ? null : (data.user?.id ?? null),
      ipAddress,
    });

    return NextResponse.json(
      { ok: true, message: GENERIC_REGISTER_MESSAGE },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
