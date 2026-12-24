import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireGlobalRole } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { uuidSchema } from '@/lib/validation/common';
import {
  promoteStorefrontDocument,
  revokePromotedDocument,
} from '@/services/pharmacy/document.service';

export const dynamic = 'force-dynamic';

const revokeSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

export async function POST(
  request: NextRequest,
  routeContext: { params: Promise<{ id: string }> }
) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('document_review', ipAddress);

    const adminContext = await requireGlobalRole('super_admin');

    const { id } = await routeContext.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse(400, 'INVALID_ID', 'Invalid document ID.');
    }

    const result = await promoteStorefrontDocument(
      adminContext,
      parsedId.data,
      ipAddress
    );

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  routeContext: { params: Promise<{ id: string }> }
) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('document_review', ipAddress);

    const adminContext = await requireGlobalRole('super_admin');

    const { id } = await routeContext.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse(400, 'INVALID_ID', 'Invalid document ID.');
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.');
    }

    const parsed = revokeSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        'A revocation reason of at least 5 characters is required.'
      );
    }

    await revokePromotedDocument(
      adminContext,
      parsedId.data,
      parsed.data.reason,
      ipAddress
    );

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
