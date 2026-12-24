import { NextResponse, type NextRequest } from 'next/server';
import { requireAnyGlobalRole } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { uuidSchema } from '@/lib/validation/common';
import { getAdminApplicationDetail } from '@/services/pharmacy/onboarding.service';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAnyGlobalRole(['super_admin', 'support_reviewer']);

    const { id } = await context.params;
    const parsedId = uuidSchema.safeParse(id);
    if (!parsedId.success) {
      return errorResponse(400, 'INVALID_ID', 'Invalid application ID.');
    }

    const application = await getAdminApplicationDetail(parsedId.data);
    return NextResponse.json({ application }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
