import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import {
  ApiError,
  handleApiError,
  methodNotAllowedResponse,
} from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { getConfiguredStorefront } from '@/services/public/storefront.service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const PUBLIC_STOREFRONT_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, private, no-cache, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(request: NextRequest) {
  const requestId = crypto.randomUUID();
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('public_storefront', ipAddress);

    if (request.nextUrl.searchParams.size > 0) {
      throw new ApiError(
        400,
        'UNSUPPORTED_FILTER',
        'Query parameters are not supported on the storefront endpoint.'
      );
    }

    const storefront = await getConfiguredStorefront();

    return NextResponse.json(storefront, {
      status: 200,
      headers: {
        ...PUBLIC_STOREFRONT_HEADERS,
        'X-Request-Id': requestId,
      },
    });
  } catch (err) {
    const response = handleApiError(err);
    Object.entries(PUBLIC_STOREFRONT_HEADERS).forEach(([k, v]) => {
      response.headers.set(k, v);
    });
    response.headers.set('X-Request-Id', requestId);
    return response;
  }
}

export async function POST() {
  return methodNotAllowedResponse('GET', PUBLIC_STOREFRONT_HEADERS);
}

export async function PUT() {
  return methodNotAllowedResponse('GET', PUBLIC_STOREFRONT_HEADERS);
}

export async function PATCH() {
  return methodNotAllowedResponse('GET', PUBLIC_STOREFRONT_HEADERS);
}

export async function DELETE() {
  return methodNotAllowedResponse('GET', PUBLIC_STOREFRONT_HEADERS);
}
