import { NextResponse, type NextRequest } from 'next/server';
import { requireAnyGlobalRole } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { uuidSchema } from '@/lib/validation/common';
import { createPrivateSignedUrl } from '@/services/pharmacy/document.service';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  routeContext: { params: Promise<{ id: string }> }
) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('document_signed_url', ipAddress);

    const context = await requireAnyGlobalRole([
      'super_admin',
      'support_reviewer',
    ]);

    const { id } = await routeContext.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse(400, 'INVALID_ID', 'Invalid document ID.');
    }

    const actorRole = context.globalRoles.includes('super_admin')
      ? 'super_admin'
      : 'support_reviewer';

    const result = await createPrivateSignedUrl({
      actorUserId: context.userId,
      actorRole,
      documentId: parsedId.data,
      ipAddress,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
