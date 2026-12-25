import { ApiError } from '@/lib/http/errors';
import { paginationSchema, uuidSchema } from '@/lib/validation/common';
import { PHARMACY_STATUSES, type PharmacyStatus } from '@/types/roles';

const OVERVIEW_ALLOWED_KEYS = new Set(['pharmacyId']);
const APPLICATIONS_ALLOWED_KEYS = new Set([
  'pharmacyId',
  'status',
  'page',
  'pageSize',
]);

function extractAllowedParams(
  searchParams: URLSearchParams,
  allowedKeys: Set<string>
): Record<string, string> {
  const seen = new Set<string>();
  const raw: Record<string, string> = {};

  for (const [key, value] of searchParams.entries()) {
    if (!allowedKeys.has(key)) {
      throw new ApiError(
        400,
        'UNSUPPORTED_FILTER',
        `Unsupported query parameter: ${key}.`
      );
    }
    if (seen.has(key)) {
      throw new ApiError(
        400,
        'DUPLICATE_QUERY_PARAM',
        `Duplicate query parameter: ${key}.`
      );
    }
    seen.add(key);
    raw[key] = value;
  }

  return raw;
}

export interface PharmacyOverviewQuery {
  pharmacyId?: string;
}

export function parsePharmacyOverviewQuery(
  searchParams: URLSearchParams
): PharmacyOverviewQuery {
  const raw = extractAllowedParams(searchParams, OVERVIEW_ALLOWED_KEYS);
  if (raw.pharmacyId === undefined) {
    return {};
  }

  const parsed = uuidSchema.safeParse(raw.pharmacyId);
  if (!parsed.success) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid pharmacyId.');
  }

  return { pharmacyId: parsed.data };
}

export interface PharmacyApplicationsQuery {
  pharmacyId?: string;
  status?: PharmacyStatus;
  page: number;
  pageSize: number;
}

export function parsePharmacyApplicationsQuery(
  searchParams: URLSearchParams
): PharmacyApplicationsQuery {
  const raw = extractAllowedParams(searchParams, APPLICATIONS_ALLOWED_KEYS);

  let pharmacyId: string | undefined;
  if (raw.pharmacyId !== undefined) {
    const parsedId = uuidSchema.safeParse(raw.pharmacyId);
    if (!parsedId.success) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid pharmacyId.');
    }
    pharmacyId = parsedId.data;
  }

  let status: PharmacyStatus | undefined;
  if (raw.status !== undefined) {
    if (!PHARMACY_STATUSES.includes(raw.status as PharmacyStatus)) {
      throw new ApiError(
        400,
        'INVALID_STATUS_FILTER',
        'Invalid status filter.'
      );
    }
    status = raw.status as PharmacyStatus;
  }

  const pagination = paginationSchema.safeParse({
    page: raw.page,
    pageSize: raw.pageSize,
  });

  if (!pagination.success) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      pagination.error.issues[0]?.message ?? 'Invalid pagination parameters.'
    );
  }

  return {
    pharmacyId,
    status,
    page: pagination.data.page,
    pageSize: pagination.data.pageSize,
  };
}
