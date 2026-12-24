import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { sanitizeRedirectPath } from '@/lib/security/redirect';

export const dynamic = 'force-dynamic';

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'email',
  'recovery',
  'email_change',
]);

function redirectToLoginError(request: NextRequest): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = '?error=auth_callback_failed';
  return NextResponse.redirect(url);
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const safeNext =
    type === 'recovery'
      ? '/reset-password'
      : sanitizeRedirectPath(searchParams.get('next'), '/pharmacy');

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return redirectToLoginError(request);
    }

    const redirectUrl = new URL(safeNext, request.nextUrl.origin);
    return NextResponse.redirect(redirectUrl);
  }

  if (tokenHash && type && ALLOWED_OTP_TYPES.has(type)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (error) {
      return redirectToLoginError(request);
    }

    const redirectUrl = new URL(safeNext, request.nextUrl.origin);
    return NextResponse.redirect(redirectUrl);
  }

  return redirectToLoginError(request);
}
