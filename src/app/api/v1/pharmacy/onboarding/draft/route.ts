import { NextResponse, type NextRequest } from 'next/server';
import {
  requirePharmacyMembership,
  requireVerifiedUser,
} from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import {
  createDraftSchema,
  updateDraftSchema,
} from '@/lib/validation/onboarding';
import {
  createPharmacyDraft,
  updatePharmacyDraft,
} from '@/services/pharmacy/onboarding.service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('onboarding_draft', ipAddress);

    const context = await requireVerifiedUser();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.');
    }

    const parsed = createDraftSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid pharmacy draft details.'
      );
    }

    const { pharmacy } = await createPharmacyDraft(
      context,
      parsed.data,
      ipAddress
    );

    return NextResponse.json(
      {
        ok: true,
        pharmacyId: pharmacy.id,
        slug: pharmacy.slug,
        status: pharmacy.status,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('onboarding_draft', ipAddress);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.');
    }

    const parsed = updateDraftSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid pharmacy draft update.'
      );
    }

    const context = await requirePharmacyMembership(
      ['owner', 'admin'],
      parsed.data.pharmacyId
    );

    const { pharmacy } = await updatePharmacyDraft(
      context,
      parsed.data,
      ipAddress
    );

    return NextResponse.json(
      {
        ok: true,
        pharmacy,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
