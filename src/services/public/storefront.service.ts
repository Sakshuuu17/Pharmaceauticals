import 'server-only';
import { getClientPharmacySlug } from '@/lib/env.server';
import { ApiError } from '@/lib/http/errors';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { Database, Json } from '@/types/database';

export interface PublicStorefrontLicence {
  formType: Database['public']['Enums']['licence_form_type'];
  licenceNumber: string;
  licenceHolderName: string;
  verificationStatus: Database['public']['Enums']['verification_status'];
}

export interface PublicStorefrontPharmacist {
  fullName: string;
  qualification: string;
  uppcRegistrationNo: string;
  assignmentRole: Database['public']['Enums']['assignment_role'];
  dutyTimings: string | null;
}

export interface PublicStorefrontResponse {
  slug: string;
  displayName: string;
  pharmacyType: Database['public']['Enums']['pharmacy_type'];
  status: 'approved_active' | 'suspended' | 'permanently_closed';
  addressLine: string | null;
  district: string | null;
  city: string | null;
  pincode: string | null;
  publicPhone: string | null;
  publicEmail: string | null;
  operatingHours: Json | null;
  description: string | null;
  storefrontImageUrl: string | null;
  lastStockPublishedAt: string | null;
  licences: PublicStorefrontLicence[];
  pharmacists: PublicStorefrontPharmacist[];
  stockEnabled: false;
  stock: [];
  stockDisclaimer: null;
}

export type StorefrontRpcRow =
  Database['public']['Functions']['get_configured_storefront']['Returns'][number];

export interface StorefrontServiceDeps {
  getClientSlug: () => string;
  fetchStorefrontRows: () => Promise<StorefrontRpcRow[]>;
}

async function defaultFetchStorefrontRows(): Promise<StorefrontRpcRow[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc('get_configured_storefront');

  if (error) {
    throw new ApiError(
      500,
      'STOREFRONT_QUERY_FAILED',
      'Unable to load pharmacy storefront.'
    );
  }

  return data ?? [];
}

function sanitizeLicences(raw: Json): PublicStorefrontLicence[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: PublicStorefrontLicence[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.formType === 'string' &&
      typeof obj.licenceNumber === 'string' &&
      typeof obj.licenceHolderName === 'string' &&
      typeof obj.verificationStatus === 'string'
    ) {
      result.push({
        formType:
          obj.formType as Database['public']['Enums']['licence_form_type'],
        licenceNumber: obj.licenceNumber,
        licenceHolderName: obj.licenceHolderName,
        verificationStatus:
          obj.verificationStatus as Database['public']['Enums']['verification_status'],
      });
    }
  }
  return result;
}

function sanitizePharmacists(raw: Json): PublicStorefrontPharmacist[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: PublicStorefrontPharmacist[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.fullName === 'string' &&
      typeof obj.qualification === 'string' &&
      typeof obj.uppcRegistrationNo === 'string' &&
      typeof obj.assignmentRole === 'string'
    ) {
      result.push({
        fullName: obj.fullName,
        qualification: obj.qualification,
        uppcRegistrationNo: obj.uppcRegistrationNo,
        assignmentRole:
          obj.assignmentRole as Database['public']['Enums']['assignment_role'],
        dutyTimings:
          typeof obj.dutyTimings === 'string' ? obj.dutyTimings : null,
      });
    }
  }
  return result;
}

/**
 * Explicit allowlist mapper for single-pharmacy storefront output.
 * Never returns internal IDs, legal names, private paths, or pharmacist photos.
 */
export function mapStorefrontRowToPublicResponse(
  row: StorefrontRpcRow
): PublicStorefrontResponse {
  if (
    row.status !== 'approved_active' &&
    row.status !== 'suspended' &&
    row.status !== 'permanently_closed'
  ) {
    throw new ApiError(
      404,
      'STOREFRONT_NOT_FOUND',
      'Storefront is currently unavailable.'
    );
  }

  const isActive = row.status === 'approved_active';
  return {
    slug: row.slug,
    displayName: row.display_name,
    pharmacyType: row.pharmacy_type,
    status: row.status,
    addressLine: isActive ? row.address_line : null,
    district: isActive ? row.district : null,
    city: isActive ? row.city : null,
    pincode: isActive ? row.pincode : null,
    publicPhone: isActive ? row.public_phone : null,
    publicEmail: isActive ? row.public_email : null,
    operatingHours: isActive ? row.operating_hours : null,
    description: isActive ? row.description : null,
    storefrontImageUrl:
      isActive && row.storefront_image_doc_id
        ? `/api/v1/public/documents/${row.storefront_image_doc_id}`
        : null,
    lastStockPublishedAt: isActive ? row.last_stock_published_at : null,
    licences: isActive ? sanitizeLicences(row.licences) : [],
    pharmacists: isActive ? sanitizePharmacists(row.pharmacists) : [],
    stockEnabled: false,
    stock: [],
    stockDisclaimer: null,
  };
}

export async function getConfiguredStorefront(
  deps: StorefrontServiceDeps = {
    getClientSlug: getClientPharmacySlug,
    fetchStorefrontRows: defaultFetchStorefrontRows,
  }
): Promise<PublicStorefrontResponse> {
  const configuredSlug = deps.getClientSlug();
  const rows = await deps.fetchStorefrontRows();

  if (rows.length === 0) {
    throw new ApiError(
      404,
      'STOREFRONT_NOT_FOUND',
      'Storefront is currently unavailable.'
    );
  }

  if (rows.length > 1) {
    throw new ApiError(
      503,
      'STOREFRONT_CONFIGURATION_CONFLICT',
      'Storefront configuration is ambiguous.'
    );
  }

  const row = rows[0];
  if (!row || row.slug !== configuredSlug) {
    throw new ApiError(
      503,
      'STOREFRONT_CONFIGURATION_MISMATCH',
      'Storefront configuration mismatch.'
    );
  }

  return mapStorefrontRowToPublicResponse(row);
}
