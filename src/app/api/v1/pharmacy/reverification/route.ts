import { NextResponse, type NextRequest } from 'next/server';
import { requirePharmacyMembership } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { reverificationRequestSchema } from '@/lib/validation/profile';
import { requestLegalIdentityReverification } from '@/services/pharmacy/profile.service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('profile_update', ipAddress);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.');
    }

    const parsed = reverificationRequestSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid re-verification request.'
      );
    }

    // Strictly owner only for legal-identity re-verification requests.
    const context = await requirePharmacyMembership(
      ['owner'],
      parsed.data.pharmacyId
    );

    const result = await requestLegalIdentityReverification(
      context,
      parsed.data,
      ipAddress
    );

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
