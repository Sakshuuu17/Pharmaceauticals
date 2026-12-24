import 'server-only';
import { ApiError } from '@/lib/http/errors';
import type { PharmacyScopedContext } from '@/lib/auth/guards';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  computeProfileCompletion,
  type ProfileCompletionSummary,
  type ReverificationRequestInput,
  type UpdateProfileInput,
} from '@/lib/validation/profile';
import { hashClientIp, recordAuditEvent } from '@/services/audit/audit.service';
import type { Database } from '@/types/database';

type PharmacyRow = Database['public']['Tables']['pharmacies']['Row'];

export async function getPharmacyProfile(pharmacyId: string): Promise<{
  pharmacy: PharmacyRow;
  completion: ProfileCompletionSummary;
}> {
  const supabase = await createSupabaseServerClient();
  const { data: pharmacy, error } = await supabase
    .from('pharmacies')
    .select('*')
    .eq('id', pharmacyId)
    .maybeSingle();

  if (error || !pharmacy) {
    throw new ApiError(404, 'PHARMACY_NOT_FOUND', 'Pharmacy not found.');
  }

  return {
    pharmacy,
    completion: computeProfileCompletion(pharmacy),
  };
}

/**
 * Updates non-legal pharmacy profile fields via the RLS-scoped server client.
 * Column-level UPDATE grants and RLS enforce that protected status/legal columns
 * cannot be mutated.
 */
export async function updatePharmacyProfile(
  context: PharmacyScopedContext,
  input: UpdateProfileInput,
  ipAddress: string
): Promise<{ pharmacy: PharmacyRow; completion: ProfileCompletionSummary }> {
  const supabase = await createSupabaseServerClient();

  const { data: current } = await supabase
    .from('pharmacies')
    .select('id, status')
    .eq('id', context.pharmacyId)
    .maybeSingle();

  if (!current) {
    throw new ApiError(404, 'PHARMACY_NOT_FOUND', 'Pharmacy not found.');
  }

  if (
    current.status === 'suspended' ||
    current.status === 'permanently_closed' ||
    current.status === 'rejected'
  ) {
    throw new ApiError(
      409,
      'PHARMACY_LOCKED',
      `Profile cannot be edited while pharmacy status is '${current.status}'.`
    );
  }

  const updatePayload: Database['public']['Tables']['pharmacies']['Update'] = {
    display_name: input.displayName,
    public_phone: input.publicPhone || null,
    public_email: input.publicEmail || null,
    description: input.description || null,
    ...(input.operatingHours ? { operating_hours: input.operatingHours } : {}),
  };

  const { data: updated, error } = await supabase
    .from('pharmacies')
    .update(updatePayload)
    .eq('id', context.pharmacyId)
    .select('*')
    .single();

  if (error || !updated) {
    throw new ApiError(
      500,
      'PROFILE_UPDATE_FAILED',
      'Unable to update pharmacy profile.'
    );
  }

  await recordAuditEvent({
    action: 'pharmacy.profile.updated',
    actorUserId: context.userId,
    actorRole: context.memberRole,
    entityType: 'pharmacies',
    entityId: updated.id,
    pharmacyId: updated.id,
    ipAddress,
    strict: true,
    summary: {
      updatedFields: Object.keys(updatePayload),
    },
  });

  return {
    pharmacy: updated,
    completion: computeProfileCompletion(updated),
  };
}

/**
 * Initiates a post-approval legal-identity change request (`owner` only).
 * Uses `request_legal_reverification_atomic` RPC so `pharmacy_applications` insert,
 * `approved_active` -> `re_verification_required` transition, and `audit_logs`
 * insert execute atomically under a `FOR UPDATE` row lock.
 */
export async function requestLegalIdentityReverification(
  context: PharmacyScopedContext,
  input: ReverificationRequestInput,
  ipAddress: string
): Promise<{ applicationId: string; status: 're_verification_required' }> {
  const admin = createSupabaseAdminClient();

  const { data: rpcData, error: rpcError } = await admin.rpc(
    'request_legal_reverification_atomic',
    {
      p_pharmacy_id: context.pharmacyId,
      p_actor_user_id: context.userId,
      p_actor_role: context.memberRole,
      p_payload_snapshot: {
        legal_name: input.legalName,
        address_line: input.addressLine,
        district: input.district,
        city: input.city,
        pincode: input.pincode,
        reason: input.reason,
      },
      p_reason: input.reason,
      p_ip_hash: hashClientIp(ipAddress) ?? '',
    }
  );

  if (rpcError || !rpcData || rpcData.length === 0) {
    const msg = rpcError?.message ?? '';
    if (msg.includes('PHARMACY_NOT_FOUND')) {
      throw new ApiError(404, 'PHARMACY_NOT_FOUND', 'Pharmacy not found.');
    }
    if (msg.includes('INVALID_STATUS_TRANSITION')) {
      throw new ApiError(
        409,
        'INVALID_STATUS_TRANSITION',
        'Re-verification requests are only allowed for approved active pharmacies.'
      );
    }
    throw new ApiError(
      500,
      'REVERIFICATION_CREATE_FAILED',
      'Unable to submit re-verification request.'
    );
  }

  const row = rpcData[0];
  if (!row) {
    throw new ApiError(
      500,
      'REVERIFICATION_CREATE_FAILED',
      'Unable to submit re-verification request.'
    );
  }

  return {
    applicationId: row.application_id,
    status: 're_verification_required',
  };
}
