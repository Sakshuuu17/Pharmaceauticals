import { NextResponse, type NextRequest } from 'next/server';
import {
  requirePharmacyMembership,
  requireVerifiedUser,
} from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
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

    await requireVerifiedUser();

    const { id } = await routeContext.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse(400, 'INVALID_ID', 'Invalid document ID.');
    }

    const admin = createSupabaseAdminClient();
    const { data: doc } = await admin
      .from('documents')
      .select('pharmacy_id')
      .eq('id', parsedId.data)
      .eq('is_deleted', false)
      .maybeSingle();

    if (!doc) {
      return errorResponse(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }

    const memberContext = await requirePharmacyMembership(
      ['owner', 'admin'],
      doc.pharmacy_id
    );

    const result = await createPrivateSignedUrl({
      actorUserId: memberContext.userId,
      actorRole: memberContext.memberRole,
      documentId: parsedId.data,
      expectedPharmacyId: memberContext.pharmacyId,
      ipAddress,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
