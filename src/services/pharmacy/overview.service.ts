import 'server-only';
import type { PharmacyScopedContext } from '@/lib/auth/guards';
import { ApiError } from '@/lib/http/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { PharmacyApplicationsQuery } from '@/lib/validation/pharmacy-overview';
import {
  computeProfileCompletion,
  type ProfileCompletionSummary,
} from '@/lib/validation/profile';
import type { Database } from '@/types/database';
import type { PharmacyMemberRole, PharmacyStatus } from '@/types/roles';

type ApplicationType = Database['public']['Enums']['application_type'];
type PharmacyType = Database['public']['Enums']['pharmacy_type'];
type VerificationStatus = Database['public']['Enums']['verification_status'];

export interface PharmacyApplicationSummary {
  id: string;
  pharmacyId: string;
  applicationType: ApplicationType;
  status: PharmacyStatus;
  submittedAt: string;
  reviewedAt: string | null;
  decisionNote: string | null;
}

export interface PharmacyOverviewResponse {
  pharmacy: {
    id: string;
    slug: string;
    displayName: string;
    legalName: string;
    pharmacyType: PharmacyType;
    status: PharmacyStatus;
    hasStorefrontImage: boolean;
    lastStockPublishedAt: string | null;
    updatedAt: string;
  };
  membership: {
    pharmacyId: string;
    memberRole: PharmacyMemberRole;
  };
  profileCompletion: ProfileCompletionSummary;
  counts: {
    documents: number;
    licences: { total: number; verified: number; pending: number };
    pharmacists: { total: number; verified: number; pending: number };
    applications: { total: number; pendingReview: number };
  };
  latestApplication: Omit<PharmacyApplicationSummary, 'pharmacyId'> | null;
}

export interface PaginatedPharmacyApplicationsResponse {
  items: PharmacyApplicationSummary[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface OverviewRawData {
  pharmacy: {
    id: string;
    slug: string;
    legal_name: string;
    display_name: string;
    pharmacy_type: PharmacyType;
    status: PharmacyStatus;
    address_line: string;
    public_phone: string | null;
    public_email: string | null;
    description: string | null;
    operating_hours: unknown;
    storefront_image_doc_id: string | null;
    last_stock_published_at: string | null;
    updated_at: string;
  } | null;
  documentsCount: number;
  licenceStatuses: VerificationStatus[];
  pharmacistStatuses: VerificationStatus[];
  applicationsTotal: number;
  applicationsPendingReview: number;
  latestApplication: {
    id: string;
    application_type: ApplicationType;
    status: PharmacyStatus;
    submitted_at: string;
    reviewed_at: string | null;
    decision_note: string | null;
  } | null;
}

export interface ApplicationsRawData {
  rows: Array<{
    id: string;
    pharmacy_id: string;
    application_type: ApplicationType;
    status: PharmacyStatus;
    submitted_at: string;
    reviewed_at: string | null;
    decision_note: string | null;
  }>;
  total: number;
}

export interface PharmacyOverviewDependencies {
  fetchOverviewData: (pharmacyId: string) => Promise<OverviewRawData>;
  fetchApplications: (
    pharmacyId: string,
    query: PharmacyApplicationsQuery
  ) => Promise<ApplicationsRawData>;
}

async function defaultFetchOverviewData(
  pharmacyId: string
): Promise<OverviewRawData> {
  const supabase = await createSupabaseServerClient();

  const [
    pharmacyRes,
    docsRes,
    licencesRes,
    pharmacistsRes,
    latestAppRes,
    pendingAppsRes,
  ] = await Promise.all([
    supabase
      .from('pharmacies')
      .select(
        'id, slug, legal_name, display_name, pharmacy_type, status, address_line, public_phone, public_email, description, operating_hours, storefront_image_doc_id, last_stock_published_at, updated_at'
      )
      .eq('id', pharmacyId)
      .maybeSingle(),
    supabase
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('pharmacy_id', pharmacyId)
      .eq('is_deleted', false),
    supabase
      .from('pharmacy_licences')
      .select('verification_status')
      .eq('pharmacy_id', pharmacyId),
    supabase
      .from('pharmacy_pharmacist_assignments')
      .select('verification_status')
      .eq('pharmacy_id', pharmacyId)
      .eq('is_active', true),
    supabase
      .from('pharmacy_applications')
      .select(
        'id, application_type, status, submitted_at, reviewed_at, decision_note',
        { count: 'exact' }
      )
      .eq('pharmacy_id', pharmacyId)
      .order('submitted_at', { ascending: false })
      .limit(1),
    supabase
      .from('pharmacy_applications')
      .select('id', { count: 'exact', head: true })
      .eq('pharmacy_id', pharmacyId)
      .eq('status', 'pending_review'),
  ]);

  if (
    pharmacyRes.error ||
    docsRes.error ||
    licencesRes.error ||
    pharmacistsRes.error ||
    latestAppRes.error ||
    pendingAppsRes.error
  ) {
    throw new ApiError(
      500,
      'OVERVIEW_FETCH_FAILED',
      'Unable to load pharmacy overview.'
    );
  }

  return {
    pharmacy: pharmacyRes.data,
    documentsCount: docsRes.count ?? 0,
    licenceStatuses: (licencesRes.data ?? []).map((r) => r.verification_status),
    pharmacistStatuses: (pharmacistsRes.data ?? []).map(
      (r) => r.verification_status
    ),
    applicationsTotal: latestAppRes.count ?? 0,
    applicationsPendingReview: pendingAppsRes.count ?? 0,
    latestApplication: latestAppRes.data?.[0] ?? null,
  };
}

async function defaultFetchApplications(
  pharmacyId: string,
  query: PharmacyApplicationsQuery
): Promise<ApplicationsRawData> {
  const supabase = await createSupabaseServerClient();
  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;

  let builder = supabase
    .from('pharmacy_applications')
    .select(
      'id, pharmacy_id, application_type, status, submitted_at, reviewed_at, decision_note',
      { count: 'exact' }
    )
    .eq('pharmacy_id', pharmacyId);

  if (query.status) {
    builder = builder.eq('status', query.status);
  }

  const { data, count, error } = await builder
    .order('submitted_at', { ascending: false })
    .range(from, to);

  if (error) {
    throw new ApiError(
      500,
      'APPLICATIONS_FETCH_FAILED',
      'Unable to load pharmacy applications.'
    );
  }

  return {
    rows: data ?? [],
    total: count ?? 0,
  };
}

const defaultDeps: PharmacyOverviewDependencies = {
  fetchOverviewData: defaultFetchOverviewData,
  fetchApplications: defaultFetchApplications,
};

function summarizeVerificationStatuses(statuses: VerificationStatus[]) {
  let verified = 0;
  let pending = 0;
  for (const s of statuses) {
    if (s === 'verified') verified += 1;
    else if (s === 'pending') pending += 1;
  }
  return { total: statuses.length, verified, pending };
}

/**
 * Returns tenant-scoped overview metrics and profile completion for the
 * authenticated pharmacy member (`owner`, `admin`, or `staff`).
 */
export async function getPharmacyOverview(
  context: PharmacyScopedContext,
  deps: PharmacyOverviewDependencies = defaultDeps
): Promise<PharmacyOverviewResponse> {
  const raw = await deps.fetchOverviewData(context.pharmacyId);
  if (!raw.pharmacy) {
    throw new ApiError(404, 'PHARMACY_NOT_FOUND', 'Pharmacy not found.');
  }

  const p = raw.pharmacy;

  return {
    pharmacy: {
      id: p.id,
      slug: p.slug,
      displayName: p.display_name,
      legalName: p.legal_name,
      pharmacyType: p.pharmacy_type,
      status: p.status,
      hasStorefrontImage: Boolean(p.storefront_image_doc_id),
      lastStockPublishedAt: p.last_stock_published_at,
      updatedAt: p.updated_at,
    },
    membership: {
      pharmacyId: context.pharmacyId,
      memberRole: context.memberRole,
    },
    profileCompletion: computeProfileCompletion(p),
    counts: {
      documents: raw.documentsCount,
      licences: summarizeVerificationStatuses(raw.licenceStatuses),
      pharmacists: summarizeVerificationStatuses(raw.pharmacistStatuses),
      applications: {
        total: raw.applicationsTotal,
        pendingReview: raw.applicationsPendingReview,
      },
    },
    latestApplication: raw.latestApplication
      ? {
          id: raw.latestApplication.id,
          applicationType: raw.latestApplication.application_type,
          status: raw.latestApplication.status,
          submittedAt: raw.latestApplication.submitted_at,
          reviewedAt: raw.latestApplication.reviewed_at,
          decisionNote: raw.latestApplication.decision_note,
        }
      : null,
  };
}

/**
 * Lists tenant-scoped `pharmacy_applications` with canonical pagination and
 * strict field allowlisting (omitting `submitted_by`, `reviewed_by`, `payload_snapshot`).
 */
export async function listPharmacyApplications(
  context: PharmacyScopedContext,
  query: PharmacyApplicationsQuery,
  deps: PharmacyOverviewDependencies = defaultDeps
): Promise<PaginatedPharmacyApplicationsResponse> {
  const { rows, total } = await deps.fetchApplications(
    context.pharmacyId,
    query
  );

  return {
    items: rows.map((row) => ({
      id: row.id,
      pharmacyId: row.pharmacy_id,
      applicationType: row.application_type,
      status: row.status,
      submittedAt: row.submitted_at,
      reviewedAt: row.reviewed_at,
      decisionNote: row.decision_note,
    })),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    },
  };
}
