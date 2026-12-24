import 'server-only';
import {
  requireAuthenticatedUser,
  requireVerifiedUser,
} from '@/lib/auth/guards';
import { ApiError } from '@/lib/http/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { UpdateAccountProfileInput } from '@/lib/validation/account';
import { recordAuditEvent } from '@/services/audit/audit.service';
import {
  getActivePharmacyMemberships,
  getUserProfile,
  type ActivePharmacyMembership,
} from '@/services/auth/session.service';
import type { Database } from '@/types/database';
import type { GlobalRole } from '@/types/roles';

export interface AccountContextResponse {
  userId: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  phone: string | null;
  globalRoles: GlobalRole[];
  memberships: ActivePharmacyMembership[];
}

export interface UpdatedAccountProfileResponse {
  ok: true;
  profile: {
    userId: string;
    fullName: string;
    phone: string | null;
    updatedAt: string;
  };
}

export interface AccountServiceDependencies {
  requireAuthenticatedUser: typeof requireAuthenticatedUser;
  requireVerifiedUser: typeof requireVerifiedUser;
  getUserProfile: typeof getUserProfile;
  getActivePharmacyMemberships: typeof getActivePharmacyMemberships;
  updateOwnProfile: (
    userId: string,
    payload: Database['public']['Tables']['user_profiles']['Update']
  ) => Promise<{
    id: string;
    full_name: string;
    phone: string | null;
    updated_at: string;
  }>;
  recordAuditEvent: typeof recordAuditEvent;
}

async function defaultUpdateOwnProfile(
  userId: string,
  payload: Database['public']['Tables']['user_profiles']['Update']
) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('user_profiles')
    .update(payload)
    .eq('id', userId)
    .select('id, full_name, phone, updated_at')
    .single();

  if (error || !data) {
    throw new ApiError(
      500,
      'ACCOUNT_UPDATE_FAILED',
      'Unable to update account profile.'
    );
  }

  return data;
}

const defaultDeps: AccountServiceDependencies = {
  requireAuthenticatedUser,
  requireVerifiedUser,
  getUserProfile,
  getActivePharmacyMemberships,
  updateOwnProfile: defaultUpdateOwnProfile,
  recordAuditEvent,
};

/**
 * Returns the authenticated user's own account context, including email
 * verification status, global roles, and active pharmacy memberships.
 */
export async function getAccountContext(
  deps: AccountServiceDependencies = defaultDeps
): Promise<AccountContextResponse> {
  const context = await deps.requireAuthenticatedUser();
  const [profile, memberships] = await Promise.all([
    deps.getUserProfile(context.userId),
    deps.getActivePharmacyMemberships(context.userId),
  ]);

  if (!profile) {
    throw new ApiError(
      403,
      'PROFILE_NOT_FOUND',
      'Your account profile is unavailable.'
    );
  }

  return {
    userId: context.userId,
    email: context.email,
    emailVerified: context.emailVerified,
    fullName: profile.full_name,
    phone: profile.phone,
    globalRoles: context.globalRoles,
    memberships,
  };
}

/**
 * Updates only `full_name` and/or `phone` on the verified user's own
 * `user_profiles` row via the authenticated Supabase client (RLS + column grants).
 */
export async function updateAccountProfile(
  input: UpdateAccountProfileInput,
  ipAddress: string,
  deps: AccountServiceDependencies = defaultDeps
): Promise<UpdatedAccountProfileResponse> {
  const context = await deps.requireVerifiedUser();

  const updatePayload: Database['public']['Tables']['user_profiles']['Update'] =
    {};

  if (input.fullName !== undefined) {
    updatePayload.full_name = input.fullName;
  }

  if (input.phone !== undefined) {
    updatePayload.phone = input.phone === '' ? null : input.phone;
  }

  const updated = await deps.updateOwnProfile(context.userId, updatePayload);

  await deps.recordAuditEvent({
    action: 'account.profile_updated',
    actorUserId: context.userId,
    actorRole: context.globalRoles[0] ?? 'authenticated_user',
    entityType: 'user_profiles',
    entityId: context.userId,
    ipAddress,
    summary: {
      updatedFields: Object.keys(updatePayload),
    },
  });

  return {
    ok: true,
    profile: {
      userId: updated.id,
      fullName: updated.full_name,
      phone: updated.phone,
      updatedAt: updated.updated_at,
    },
  };
}
