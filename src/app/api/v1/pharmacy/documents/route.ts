import { NextResponse, type NextRequest } from 'next/server';
import { requirePharmacyMembership } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { uuidSchema } from '@/lib/validation/common';
import { listPharmacyDocuments } from '@/services/pharmacy/document.service';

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
      ['owner', 'admin'],
      validatedId
    );
    const documents = await listPharmacyDocuments(context.pharmacyId);

    return NextResponse.json({ documents }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
