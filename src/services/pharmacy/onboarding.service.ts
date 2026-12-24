import 'server-only';
import { ApiError } from '@/lib/http/errors';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  assertOnboardingTransition,
  isDraftEditableStatus,
} from '@/lib/pharmacy/onboarding-state';
import type {
  AdminDecisionInput,
  CreateDraftInput,
  SubmitApplicationInput,
  UpdateDraftInput,
} from '@/lib/validation/onboarding';
import type {
  AuthenticatedContext,
  PharmacyScopedContext,
} from '@/lib/auth/guards';
import { hashClientIp, recordAuditEvent } from '@/services/audit/audit.service';
import type { Database } from '@/types/database';
import type { PharmacyStatus } from '@/types/roles';

type PharmacyRow = Database['public']['Tables']['pharmacies']['Row'];
type ApplicationRow =
  Database['public']['Tables']['pharmacy_applications']['Row'];

/**
 * Creates a new pharmacy draft and assigns the verified creator as `owner`.
 * Uses `createSupabaseAdminClient()` because `authenticated` has zero
 * direct INSERT privileges on `pharmacies` or `pharmacy_memberships`.
 */
export async function createPharmacyDraft(
  context: AuthenticatedContext,
  input: CreateDraftInput,
  ipAddress: string
): Promise<{ pharmacy: PharmacyRow }> {
  const admin = createSupabaseAdminClient();

  const { data: existingSlug } = await admin
    .from('pharmacies')
    .select('id')
    .eq('slug', input.slug)
    .maybeSingle();

  const { data: historicalSlug } = await admin
    .from('pharmacy_slug_history')
    .select('id')
    .eq('old_slug', input.slug)
    .maybeSingle();

  if (existingSlug || historicalSlug) {
    throw new ApiError(
      409,
      'SLUG_CONFLICT',
      'This pharmacy URL slug is already in use.'
    );
  }

  // Prevent duplicate active onboarding for the same owner & legal name + pincode.
  const { data: existingMemberships } = await admin
    .from('pharmacy_memberships')
    .select('pharmacy_id')
    .eq('user_id', context.userId)
    .eq('is_active', true)
    .is('effective_to', null);

  const memberPharmacyIds = (existingMemberships ?? []).map(
    (m) => m.pharmacy_id
  );
  if (memberPharmacyIds.length > 0) {
    const { data: duplicateDraft } = await admin
      .from('pharmacies')
      .select('id')
      .in('id', memberPharmacyIds)
      .ilike('legal_name', input.legalName)
      .eq('pincode', input.pincode)
      .in('status', ['draft', 'pending_review', 'needs_correction'])
      .maybeSingle();

    if (duplicateDraft) {
      throw new ApiError(
        409,
        'DUPLICATE_APPLICATION',
        'An active application already exists for this pharmacy name and PIN code.'
      );
    }
  }

  const { data: pharmacy, error: insertPharmacyError } = await admin
    .from('pharmacies')
    .insert({
      slug: input.slug,
      legal_name: input.legalName,
      display_name: input.displayName,
      pharmacy_type: input.pharmacyType,
      status: 'draft',
      address_line: input.addressLine,
      district: input.district,
      city: input.city,
      pincode: input.pincode,
      public_phone: input.publicPhone || null,
      public_email: input.publicEmail || null,
    })
    .select('*')
    .single();

  if (insertPharmacyError || !pharmacy) {
    if (insertPharmacyError?.code === '23505') {
      throw new ApiError(
        409,
        'SLUG_CONFLICT',
        'This pharmacy URL slug is already in use.'
      );
    }
    throw new ApiError(
      500,
      'DRAFT_CREATE_FAILED',
      'Unable to create pharmacy draft.'
    );
  }

  const { error: membershipError } = await admin
    .from('pharmacy_memberships')
    .insert({
      pharmacy_id: pharmacy.id,
      user_id: context.userId,
      member_role: 'owner',
      is_active: true,
    });

  if (membershipError) {
    // Compensating rollback to avoid orphaned pharmacy without owner.
    await admin.from('pharmacies').delete().eq('id', pharmacy.id);
    throw new ApiError(
      500,
      'MEMBERSHIP_CREATE_FAILED',
      'Unable to assign pharmacy ownership.'
    );
  }

  await recordAuditEvent({
    action: 'pharmacy.draft.created',
    actorUserId: context.userId,
    actorRole: 'owner',
    entityType: 'pharmacies',
    entityId: pharmacy.id,
    pharmacyId: pharmacy.id,
    ipAddress,
    strict: true,
    summary: {
      slug: pharmacy.slug,
      pharmacyType: pharmacy.pharmacy_type,
    },
  });

  return { pharmacy };
}

/**
 * Updates an existing pharmacy draft while in `draft` or `needs_correction`.
 */
export async function updatePharmacyDraft(
  context: PharmacyScopedContext,
  input: UpdateDraftInput,
  ipAddress: string
): Promise<{ pharmacy: PharmacyRow }> {
  const admin = createSupabaseAdminClient();

  const { data: current } = await admin
    .from('pharmacies')
    .select('*')
    .eq('id', input.pharmacyId)
    .maybeSingle();

  if (!current) {
    throw new ApiError(404, 'PHARMACY_NOT_FOUND', 'Pharmacy not found.');
  }

  if (!isDraftEditableStatus(current.status)) {
    throw new ApiError(
      409,
      'DRAFT_LOCKED',
      `Pharmacy details cannot be edited while status is '${current.status}'.`
    );
  }

  if (input.slug !== current.slug) {
    const { data: conflict } = await admin
      .from('pharmacies')
      .select('id')
      .eq('slug', input.slug)
      .neq('id', current.id)
      .maybeSingle();
    const { data: histConflict } = await admin
      .from('pharmacy_slug_history')
      .select('id')
      .eq('old_slug', input.slug)
      .maybeSingle();

    if (conflict || histConflict) {
      throw new ApiError(
        409,
        'SLUG_CONFLICT',
        'This pharmacy URL slug is already in use.'
      );
    }
  }

  const { data: updated, error: updateError } = await admin
    .from('pharmacies')
    .update({
      slug: input.slug,
      legal_name: input.legalName,
      display_name: input.displayName,
      pharmacy_type: input.pharmacyType,
      address_line: input.addressLine,
      district: input.district,
      city: input.city,
      pincode: input.pincode,
      public_phone: input.publicPhone || null,
      public_email: input.publicEmail || null,
    })
    .eq('id', current.id)
    .select('*')
    .single();

  if (updateError || !updated) {
    throw new ApiError(
      500,
      'DRAFT_UPDATE_FAILED',
      'Unable to update pharmacy draft.'
    );
  }

  await recordAuditEvent({
    action: 'pharmacy.draft.updated',
    actorUserId: context.userId,
    actorRole: context.memberRole,
    entityType: 'pharmacies',
    entityId: updated.id,
    pharmacyId: updated.id,
    ipAddress,
    strict: true,
    summary: { status: updated.status },
  });

  return { pharmacy: updated };
}

/**
 * Atomically submits or resubmits a pharmacy onboarding application via PostgreSQL RPC
 * (`submit_pharmacy_application_atomic`) with FOR UPDATE row locking (ONB-AUD-01).
 */
export async function submitPharmacyApplication(
  context: PharmacyScopedContext,
  input: SubmitApplicationInput,
  ipAddress: string
): Promise<{ applicationId: string; status: PharmacyStatus }> {
  const admin = createSupabaseAdminClient();

  const { data: pharmacy } = await admin
    .from('pharmacies')
    .select('*')
    .eq('id', input.pharmacyId)
    .maybeSingle();

  if (!pharmacy) {
    throw new ApiError(404, 'PHARMACY_NOT_FOUND', 'Pharmacy not found.');
  }

  assertOnboardingTransition(pharmacy.status, 'pending_review', 'applicant');

  const snapshot = {
    legal_name: pharmacy.legal_name,
    display_name: pharmacy.display_name,
    slug: pharmacy.slug,
    pharmacy_type: pharmacy.pharmacy_type,
    address_line: pharmacy.address_line,
    district: pharmacy.district,
    city: pharmacy.city,
    pincode: pharmacy.pincode,
    public_phone: pharmacy.public_phone,
    public_email: pharmacy.public_email,
    attestation_accepted: true,
    applicant_note: input.applicantNote ?? null,
  };

  const { data: rpcData, error: rpcError } = await admin.rpc(
    'submit_pharmacy_application_atomic',
    {
      p_pharmacy_id: pharmacy.id,
      p_actor_user_id: context.userId,
      p_actor_role: context.memberRole,
      p_payload: snapshot,
      p_ip_hash: hashClientIp(ipAddress) ?? '',
    }
  );

  if (rpcError || !rpcData || rpcData.length === 0) {
    const msg = rpcError?.message ?? '';
    if (msg.includes('INVALID_STATUS_TRANSITION')) {
      throw new ApiError(
        409,
        'INVALID_STATUS_TRANSITION',
        'Application status changed concurrently and can no longer be submitted.'
      );
    }
    if (msg.includes('PHARMACY_NOT_FOUND')) {
      throw new ApiError(404, 'PHARMACY_NOT_FOUND', 'Pharmacy not found.');
    }
    throw new ApiError(
      500,
      'APPLICATION_SUBMIT_FAILED',
      'Unable to submit application.'
    );
  }

  const row = rpcData[0];
  if (!row) {
    throw new ApiError(
      500,
      'APPLICATION_SUBMIT_FAILED',
      'Unable to submit application.'
    );
  }

  return { applicationId: row.application_id, status: row.new_status };
}

/**
 * Reads the pharmacy and latest application for an authorized member via RLS-scoped client.
 */
export async function getPharmacyOnboardingState(pharmacyId: string): Promise<{
  pharmacy: PharmacyRow | null;
  latestApplication: ApplicationRow | null;
}> {
  const supabase = await createSupabaseServerClient();
  const { data: pharmacy } = await supabase
    .from('pharmacies')
    .select('*')
    .eq('id', pharmacyId)
    .maybeSingle();

  const { data: latestApplication } = await supabase
    .from('pharmacy_applications')
    .select('*')
    .eq('pharmacy_id', pharmacyId)
    .order('submitted_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return { pharmacy, latestApplication };
}

/**
 * Lists onboarding applications for authorized `super_admin` or `support_reviewer`.
 */
export async function listAdminApplications(params: {
  status?: PharmacyStatus;
  page: number;
  pageSize: number;
}) {
  const supabase = await createSupabaseServerClient();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from('pharmacy_applications')
    .select(
      'id, pharmacy_id, application_type, status, submitted_at, reviewed_at, decision_note, pharmacies ( display_name, slug, district, city )',
      { count: 'exact' }
    )
    .order('submitted_at', { ascending: false })
    .range(from, to);

  if (params.status) {
    query = query.eq('status', params.status);
  }

  const { data, count, error } = await query;
  if (error) {
    throw new ApiError(
      500,
      'ADMIN_QUERY_FAILED',
      'Unable to load applications.'
    );
  }

  return { items: data ?? [], total: count ?? 0 };
}

/**
 * Reads full application detail for `super_admin` or `support_reviewer`.
 */
export async function getAdminApplicationDetail(applicationId: string) {
  const supabase = await createSupabaseServerClient();
  const { data: application, error } = await supabase
    .from('pharmacy_applications')
    .select('*, pharmacies (*)')
    .eq('id', applicationId)
    .maybeSingle();

  if (error || !application) {
    throw new ApiError(404, 'APPLICATION_NOT_FOUND', 'Application not found.');
  }

  return application;
}

/**
 * Super Admin decision on a submitted application (`approved_active`, `needs_correction`, `rejected`).
 * Strictly prevents self-approval (`submitted_by === admin` or active membership on same pharmacy).
 */
export async function decidePharmacyApplication(
  adminContext: AuthenticatedContext,
  applicationId: string,
  input: AdminDecisionInput,
  ipAddress: string
): Promise<{ applicationId: string; pharmacyStatus: PharmacyStatus }> {
  const admin = createSupabaseAdminClient();

  const { data: rpcData, error: rpcError } = await admin.rpc(
    'decide_pharmacy_application_atomic',
    {
      p_application_id: applicationId,
      p_admin_user_id: adminContext.userId,
      p_decision: input.decision,
      p_decision_note: input.decisionNote ?? '',
      p_ip_hash: hashClientIp(ipAddress) ?? '',
    }
  );

  if (rpcError || !rpcData || rpcData.length === 0) {
    const msg = rpcError?.message ?? '';
    if (msg.includes('APPLICATION_NOT_FOUND')) {
      throw new ApiError(
        404,
        'APPLICATION_NOT_FOUND',
        'Application not found.'
      );
    }
    if (msg.includes('PHARMACY_NOT_FOUND')) {
      throw new ApiError(404, 'PHARMACY_NOT_FOUND', 'Pharmacy not found.');
    }
    if (msg.includes('SELF_APPROVAL_FORBIDDEN')) {
      throw new ApiError(
        403,
        'SELF_APPROVAL_FORBIDDEN',
        'You cannot review or approve your own pharmacy application.'
      );
    }
    if (msg.includes('ALREADY_DECIDED')) {
      throw new ApiError(
        409,
        'ALREADY_DECIDED',
        'Application has already been decided.'
      );
    }
    if (msg.includes('INVALID_STATUS_TRANSITION')) {
      throw new ApiError(
        409,
        'INVALID_STATUS_TRANSITION',
        'Pharmacy status does not permit this decision.'
      );
    }
    throw new ApiError(
      500,
      'DECISION_UPDATE_FAILED',
      'Unable to record application decision.'
    );
  }

  const row = rpcData[0];
  if (!row) {
    throw new ApiError(
      500,
      'DECISION_UPDATE_FAILED',
      'Unable to record application decision.'
    );
  }

  return {
    applicationId: row.application_id,
    pharmacyStatus: row.new_status,
  };
}
