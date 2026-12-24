import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { requireVerifiedUser } from '@/lib/auth/guards';
import {
  errorResponse,
  handleApiError,
  methodNotAllowedResponse,
  NO_STORE_SECURITY_HEADERS,
} from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { updateAccountProfileSchema } from '@/lib/validation/account';
import {
  getAccountContext,
  updateAccountProfile,
} from '@/services/account/account.service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const requestId = crypto.randomUUID();
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('account_read', ipAddress);

    const account = await getAccountContext();

    return NextResponse.json(account, {
      status: 200,
      headers: {
        ...NO_STORE_SECURITY_HEADERS,
        'X-Request-Id': requestId,
      },
    });
  } catch (err) {
    return handleApiError(err, requestId, NO_STORE_SECURITY_HEADERS);
  }
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const requestId = crypto.randomUUID();
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('account_update', ipAddress);
    await requireVerifiedUser();

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse(400, 'INVALID_JSON', 'Invalid JSON request body.', {
        requestId,
        headers: NO_STORE_SECURITY_HEADERS,
      });
    }

    const parsed = updateAccountProfileSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid account update payload.',
        {
          requestId,
          headers: NO_STORE_SECURITY_HEADERS,
        }
      );
    }

    const result = await updateAccountProfile(parsed.data, ipAddress);

    return NextResponse.json(result, {
      status: 200,
      headers: {
        ...NO_STORE_SECURITY_HEADERS,
        'X-Request-Id': requestId,
      },
    });
  } catch (err) {
    return handleApiError(err, requestId, NO_STORE_SECURITY_HEADERS);
  }
}

export async function POST(): Promise<NextResponse> {
  return methodNotAllowedResponse('GET, PATCH', NO_STORE_SECURITY_HEADERS);
}

export async function PUT(): Promise<NextResponse> {
  return methodNotAllowedResponse('GET, PATCH', NO_STORE_SECURITY_HEADERS);
}

export async function DELETE(): Promise<NextResponse> {
  return methodNotAllowedResponse('GET, PATCH', NO_STORE_SECURITY_HEADERS);
}
