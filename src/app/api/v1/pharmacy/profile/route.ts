import { NextResponse, type NextRequest } from 'next/server';
import { requirePharmacyMembership } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { uuidSchema } from '@/lib/validation/common';
import { updateProfileSchema } from '@/lib/validation/profile';
import {
  getPharmacyProfile,
  updatePharmacyProfile,
} from '@/services/pharmacy/profile.service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const pharmacyIdParam = request.nextUrl.searchParams.get('pharmacyId');
    let validatedId: string | undefined;

    if (pharmacyIdParam !== null) {
      const parsed = uuidSchema.safeParse(pharmacyIdParam);
      if (!parsed.success) {
        return errorResponse(400, 'INVALID_ID', 'Invalid pharmacyId.');
      }
      validatedId = parsed.data;
    }

    const context = await requirePharmacyMembership(
      ['owner', 'admin', 'staff'],
      validatedId
    );
    const result = await getPharmacyProfile(context.pharmacyId);

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('profile_update', ipAddress);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.');
    }

    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid profile details.'
      );
    }

    // Only owner and admin may edit non-legal profile fields; staff receives 403.
    const context = await requirePharmacyMembership(
      ['owner', 'admin'],
      parsed.data.pharmacyId
    );

    const result = await updatePharmacyProfile(context, parsed.data, ipAddress);

    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
