import 'server-only';
import type { GlobalRole, PharmacyMemberRole } from '@/types/roles';

/**
 * Authorization guard interfaces prepared for Phase 2C.
 *
 * SECURITY: These stubs deliberately fail closed (`throw`) so incomplete
 * authorization can never accidentally grant access. Never rely on
 * client-side checks or redirects as the security boundary.
 */

export interface AuthenticatedContext {
  userId: string;
  email: string;
  globalRoles: GlobalRole[];
}

export interface PharmacyScopedContext extends AuthenticatedContext {
  pharmacyId: string;
  memberRole: PharmacyMemberRole;
}

export async function requireAuthenticatedUser(): Promise<AuthenticatedContext> {
  throw new Error(
    'Authentication is not implemented in Phase 2A (fails closed).'
  );
}

export async function requireGlobalRole(
  _role: GlobalRole
): Promise<AuthenticatedContext> {
  throw new Error(
    `Role guard (${_role}) is not implemented in Phase 2A (fails closed).`
  );
}

export async function requirePharmacyMembership(
  _allowedRoles: PharmacyMemberRole[]
): Promise<PharmacyScopedContext> {
  throw new Error(
    `Pharmacy membership guard (${_allowedRoles.join(', ')}) is not implemented in Phase 2A (fails closed).`
  );
}
