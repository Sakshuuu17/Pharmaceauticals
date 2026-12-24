import { NextResponse, type NextRequest } from 'next/server';
import { requireAnyGlobalRole } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { paginationSchema } from '@/lib/validation/common';
import { listAdminApplications } from '@/services/pharmacy/onboarding.service';
import { PHARMACY_STATUSES, type PharmacyStatus } from '@/types/roles';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requireAnyGlobalRole(['super_admin', 'support_reviewer']);

    const { searchParams } = request.nextUrl;
    const statusParam = searchParams.get('status');
    let statusFilter: PharmacyStatus | undefined;

    if (statusParam) {
      if (!PHARMACY_STATUSES.includes(statusParam as PharmacyStatus)) {
        return errorResponse(
          400,
          'INVALID_STATUS_FILTER',
          'Invalid status filter.'
        );
      }
      statusFilter = statusParam as PharmacyStatus;
    }

    const pagination = paginationSchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      pageSize: searchParams.get('pageSize') ?? undefined,
    });

    if (!pagination.success) {
      return errorResponse(400, 'VALIDATION_ERROR', 'Invalid pagination.');
    }

    const result = await listAdminApplications({
      status: statusFilter,
      page: pagination.data.page,
      pageSize: pagination.data.pageSize,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
