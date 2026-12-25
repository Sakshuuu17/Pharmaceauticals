import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { requirePharmacyMembership } from '@/lib/auth/guards';
import {
  handleApiError,
  methodNotAllowedResponse,
  NO_STORE_SECURITY_HEADERS,
} from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { enforceAuthRateLimit } from '@/lib/security/rate-limit';
import { parsePharmacyApplicationsQuery } from '@/lib/validation/pharmacy-overview';
import { listPharmacyApplications } from '@/services/pharmacy/overview.service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const requestId = crypto.randomUUID();
  try {
    const ipAddress = getTrustedClientIp(request.headers);
    await enforceAuthRateLimit('pharmacy_read', ipAddress);

    const query = parsePharmacyApplicationsQuery(request.nextUrl.searchParams);
    const context = await requirePharmacyMembership(
      ['owner', 'admin'],
      query.pharmacyId
    );

    const result = await listPharmacyApplications(context, query);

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
  return methodNotAllowedResponse('GET', NO_STORE_SECURITY_HEADERS);
}

export async function PUT(): Promise<NextResponse> {
  return methodNotAllowedResponse('GET', NO_STORE_SECURITY_HEADERS);
}

export async function PATCH(): Promise<NextResponse> {
  return methodNotAllowedResponse('GET', NO_STORE_SECURITY_HEADERS);
}

export async function DELETE(): Promise<NextResponse> {
  return methodNotAllowedResponse('GET', NO_STORE_SECURITY_HEADERS);
}
