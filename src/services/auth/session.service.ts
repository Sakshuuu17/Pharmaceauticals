import 'server-only';
import type { User } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { ApiError } from '@/lib/http/errors';
import type { Database } from '@/types/database';
import type { GlobalRole, PharmacyMemberRole } from '@/types/roles';

export type UserProfileRow =
  Database['public']['Tables']['user_profiles']['Row'];

export interface ActivePharmacyMembership {
  pharmacyId: string;
  memberRole: PharmacyMemberRole;
  pharmacyName?: string;
  pharmacySlug?: string;
  pharmacyStatus?: Database['public']['Enums']['pharmacy_status'];
}

/**
 * Verifies the current user with Supabase Auth (`auth.getUser()`).
 * Never trusts `getSession()` alone on the server.
 */
export async function getAuthenticatedUser(): Promise<User | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
}

/**
 * Reads a user's `public.user_profiles` row via the RLS-scoped server client.
 */
export async function getUserProfile(
  userId: string
): Promise<UserProfileRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('user_profiles')
    .select('id, full_name, phone, status, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return data;
}

/**
 * Resolves the authenticated user and verifies their `user_profiles.status` is `active`.
 * Disabled accounts are signed out and rejected immediately.
 */
export async function getAuthenticatedProfile(): Promise<{
  user: User;
  profile: UserProfileRow;
} | null> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return null;
  }

  const profile = await getUserProfile(user.id);
  if (!profile) {
    throw new ApiError(
      403,
      'PROFILE_NOT_FOUND',
      'Your account profile is unavailable.'
    );
  }

  if (profile.status !== 'active') {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
    throw new ApiError(
      403,
      'ACCOUNT_DISABLED',
      'This account has been disabled.'
    );
  }

  return { user, profile };
}

/**
 * Reads global platform roles exclusively from `public.user_roles`.
 * Never reads roles from user-editable `user_metadata`.
 */
export async function getGlobalRoles(userId: string): Promise<GlobalRole[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId);

  if (error || !data) {
    return [];
  }

  return data.map((row) => row.role);
}

/**
 * Reads active pharmacy memberships for the authenticated user.
 */
export async function getActivePharmacyMemberships(
  userId: string
): Promise<ActivePharmacyMembership[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('pharmacy_memberships')
    .select(
      'pharmacy_id, member_role, pharmacies ( display_name, slug, status )'
    )
    .eq('user_id', userId)
    .eq('is_active', true)
    .is('effective_to', null);

  if (error || !data) {
    return [];
  }

  return data.map((row) => {
    const pharmacy = Array.isArray(row.pharmacies)
      ? row.pharmacies[0]
      : row.pharmacies;
    return {
      pharmacyId: row.pharmacy_id,
      memberRole: row.member_role,
      pharmacyName: pharmacy?.display_name,
      pharmacySlug: pharmacy?.slug,
      pharmacyStatus: pharmacy?.status,
    };
  });
}
