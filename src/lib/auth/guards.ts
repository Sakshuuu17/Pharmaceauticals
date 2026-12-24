import 'server-only';
import { ApiError } from '@/lib/http/errors';
import {
  getActivePharmacyMemberships,
  getAuthenticatedProfile,
  getGlobalRoles,
  type ActivePharmacyMembership,
} from '@/services/auth/session.service';
import type { GlobalRole, PharmacyMemberRole } from '@/types/roles';

/**
 * Server-side authorization guards.
 *
 * SECURITY: Always verify identity with `supabase.auth.getUser()` and
 * `user_profiles.status === 'active'`, and read roles/memberships from
 * RLS-protected tables — never from client-supplied fields or `user_metadata`.
 */

export interface AuthenticatedContext {
  userId: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  globalRoles: GlobalRole[];
}

export interface PharmacyScopedContext extends AuthenticatedContext {
  pharmacyId: string;
  memberRole: PharmacyMemberRole;
}

export interface GuardDependencies {
  getAuthenticatedProfile: typeof getAuthenticatedProfile;
  getGlobalRoles: typeof getGlobalRoles;
  getActivePharmacyMemberships: (
    userId: string
  ) => Promise<ActivePharmacyMembership[]>;
}

const defaultDeps: GuardDependencies = {
  getAuthenticatedProfile,
  getGlobalRoles,
  getActivePharmacyMemberships,
};

export async function requireAuthenticatedUser(
  deps: GuardDependencies = defaultDeps
): Promise<AuthenticatedContext> {
  const resolved = await deps.getAuthenticatedProfile();
  if (!resolved) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication required.');
  }

  const { user, profile } = resolved;
  const globalRoles = await deps.getGlobalRoles(user.id);

  return {
    userId: user.id,
    email: user.email ?? '',
    emailVerified: Boolean(user.email_confirmed_at),
    fullName: profile.full_name,
    globalRoles,
  };
}

export async function requireVerifiedUser(
  deps: GuardDependencies = defaultDeps
): Promise<AuthenticatedContext> {
  const context = await requireAuthenticatedUser(deps);
  if (!context.emailVerified) {
    throw new ApiError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Please verify your email address before continuing.'
    );
  }
  return context;
}

export async function requireGlobalRole(
  role: GlobalRole,
  deps: GuardDependencies = defaultDeps
): Promise<AuthenticatedContext> {
  return requireAnyGlobalRole([role], deps);
}

export async function requireAnyGlobalRole(
  allowedRoles: GlobalRole[],
  deps: GuardDependencies = defaultDeps
): Promise<AuthenticatedContext> {
  const context = await requireAuthenticatedUser(deps);
  const hasMatch = allowedRoles.some((role) =>
    context.globalRoles.includes(role)
  );

  if (!hasMatch) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'You do not have permission to perform this action.'
    );
  }

  return context;
}

export async function requirePharmacyMembership(
  allowedRoles: PharmacyMemberRole[],
  targetPharmacyId?: string,
  deps: GuardDependencies = defaultDeps
): Promise<PharmacyScopedContext> {
  const context = await requireVerifiedUser(deps);
  const memberships = await deps.getActivePharmacyMemberships(context.userId);

  const singleMembership =
    memberships.length === 1 ? memberships[0] : undefined;
  const matching = targetPharmacyId
    ? memberships.find(
        (m) =>
          m.pharmacyId === targetPharmacyId &&
          allowedRoles.includes(m.memberRole)
      )
    : singleMembership && allowedRoles.includes(singleMembership.memberRole)
      ? singleMembership
      : undefined;

  if (!matching) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'Active pharmacy membership is required for this action.'
    );
  }

  return {
    ...context,
    pharmacyId: matching.pharmacyId,
    memberRole: matching.memberRole,
  };
}
