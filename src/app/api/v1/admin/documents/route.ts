import { NextResponse, type NextRequest } from 'next/server';
import { requireAnyGlobalRole } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { paginationSchema } from '@/lib/validation/common';
import { listAdminDocuments } from '@/services/pharmacy/document.service';
import type { Database } from '@/types/database';

export const dynamic = 'force-dynamic';

const ALLOWED_REVIEW_STATUSES = new Set([
  'pending_review',
  'approved',
  'rejected',
  'replacement_required',
  'expired',
  'revoked',
]);

export async function GET(request: NextRequest) {
  try {
    await requireAnyGlobalRole(['super_admin', 'support_reviewer']);

    const { searchParams } = request.nextUrl;
    const statusParam = searchParams.get('reviewStatus');
    let reviewStatus:
      Database['public']['Enums']['document_review_status'] | undefined;

    if (statusParam) {
      if (!ALLOWED_REVIEW_STATUSES.has(statusParam)) {
        return errorResponse(
          400,
          'INVALID_STATUS_FILTER',
          'Invalid reviewStatus filter.'
        );
      }
      reviewStatus =
        statusParam as Database['public']['Enums']['document_review_status'];
    }

    const pagination = paginationSchema.safeParse({
      page: searchParams.get('page') ?? undefined,
      pageSize: searchParams.get('pageSize') ?? undefined,
    });
    if (!pagination.success) {
      return errorResponse(400, 'VALIDATION_ERROR', 'Invalid pagination.');
    }

    const result = await listAdminDocuments({
      reviewStatus,
      page: pagination.data.page,
      pageSize: pagination.data.pageSize,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
