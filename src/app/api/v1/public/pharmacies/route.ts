import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import {
  ApiError,
  handleApiError,
  methodNotAllowedResponse,
} from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const RETIRED_DIRECTORY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store, private, no-cache, max-age=0',
  Pragma: 'no-cache',
  Expires: '0',
  'X-Content-Type-Options': 'nosniff',
};

export async function GET(request: NextRequest): Promise<NextResponse> {
  const requestId = crypto.randomUUID();
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('public_directory', ipAddress);

    throw new ApiError(
      410,
      'ENDPOINT_RETIRED',
      'Public pharmacy directory is not enabled for this single-pharmacy storefront.'
    );
  } catch (err) {
    const response = handleApiError(err);
    Object.entries(RETIRED_DIRECTORY_HEADERS).forEach(([k, v]) => {
      response.headers.set(k, v);
    });
    response.headers.set('X-Request-Id', requestId);
    return response;
  }
}

export async function POST() {
  return methodNotAllowedResponse('GET', RETIRED_DIRECTORY_HEADERS);
}

export async function PUT() {
  return methodNotAllowedResponse('GET', RETIRED_DIRECTORY_HEADERS);
}

export async function PATCH() {
  return methodNotAllowedResponse('GET', RETIRED_DIRECTORY_HEADERS);
}

export async function DELETE() {
  return methodNotAllowedResponse('GET', RETIRED_DIRECTORY_HEADERS);
}
