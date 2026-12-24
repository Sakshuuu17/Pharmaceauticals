import { NextResponse, type NextRequest } from 'next/server';
import { requireGlobalRole } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { uuidSchema } from '@/lib/validation/common';
import { adminDecisionSchema } from '@/lib/validation/onboarding';
import { decidePharmacyApplication } from '@/services/pharmacy/onboarding.service';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  routeContext: { params: Promise<{ id: string }> }
) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('admin_decision', ipAddress);

    // Strictly super_admin only; support_reviewer is denied with 403.
    const adminContext = await requireGlobalRole('super_admin');

    const { id } = await routeContext.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse(400, 'INVALID_ID', 'Invalid application ID.');
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.');
    }

    const parsed = adminDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid decision payload.'
      );
    }

    const result = await decidePharmacyApplication(
      adminContext,
      parsedId.data,
      parsed.data,
      ipAddress
    );

    return NextResponse.json(
      {
        ok: true,
        applicationId: result.applicationId,
        status: result.pharmacyStatus,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
