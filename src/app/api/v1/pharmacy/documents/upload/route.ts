import { NextResponse, type NextRequest } from 'next/server';
import { requirePharmacyMembership } from '@/lib/auth/guards';
import { errorResponse, handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { documentUploadMetaSchema } from '@/lib/validation/documents';
import { uploadPrivateDocument } from '@/services/pharmacy/document.service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('document_upload', ipAddress);

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return errorResponse(
        400,
        'INVALID_FORM_DATA',
        'Expected multipart/form-data upload.'
      );
    }

    const file = formData.get('file');
    if (!(file instanceof File)) {
      return errorResponse(400, 'MISSING_FILE', 'A document file is required.');
    }

    const metaParsed = documentUploadMetaSchema.safeParse({
      pharmacyId: formData.get('pharmacyId'),
      docCategory: formData.get('docCategory'),
      expiresOn: formData.get('expiresOn') || undefined,
      replaceDocumentId: formData.get('replaceDocumentId') || undefined,
    });

    if (!metaParsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        metaParsed.error.issues[0]?.message ?? 'Invalid document metadata.'
      );
    }

    const context = await requirePharmacyMembership(
      ['owner', 'admin'],
      metaParsed.data.pharmacyId
    );

    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await uploadPrivateDocument(
      context,
      metaParsed.data,
      {
        fileName: file.name,
        declaredMime: file.type,
        bytes,
      },
      ipAddress
    );

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
