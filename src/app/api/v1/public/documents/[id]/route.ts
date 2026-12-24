import { NextResponse, type NextRequest } from 'next/server';
import { ApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { uuidSchema } from '@/lib/validation/common';
import { loadControlledPublicDocument } from '@/services/pharmacy/document.service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, private, no-cache, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
};

async function handlePublicDocumentRequest(
  request: NextRequest,
  documentId: string,
  method: 'GET' | 'HEAD'
): Promise<NextResponse> {
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('public_document_delivery', ipAddress);
  } catch (err) {
    const status = err instanceof ApiError ? err.status : 503;
    return new NextResponse(null, {
      status,
      headers: NO_CACHE_SECURITY_HEADERS,
    });
  }

  const parsed = uuidSchema.safeParse(documentId);
  if (!parsed.success) {
    return new NextResponse(null, {
      status: 404,
      headers: NO_CACHE_SECURITY_HEADERS,
    });
  }

  const asset = await loadControlledPublicDocument(parsed.data);
  if (!asset) {
    return new NextResponse(null, {
      status: 404,
      headers: NO_CACHE_SECURITY_HEADERS,
    });
  }

  const headers: Record<string, string> = {
    ...NO_CACHE_SECURITY_HEADERS,
    'Content-Type': asset.mimeType,
    'Content-Length': String(asset.sizeBytes),
    'Content-Disposition': 'inline',
  };

  if (method === 'HEAD') {
    await asset.stream.cancel().catch(() => undefined);
    return new NextResponse(null, { status: 200, headers });
  }

  return new NextResponse(asset.stream, {
    status: 200,
    headers,
  });
}

export async function GET(
  request: NextRequest,
  routeContext: { params: Promise<{ id: string }> }
) {
  const { id } = await routeContext.params;
  return handlePublicDocumentRequest(request, id, 'GET');
}

export async function HEAD(
  request: NextRequest,
  routeContext: { params: Promise<{ id: string }> }
) {
  const { id } = await routeContext.params;
  return handlePublicDocumentRequest(request, id, 'HEAD');
}
