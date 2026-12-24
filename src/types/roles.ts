/**
 * Role and membership types aligned with docs/architecture/role-permission-matrix.md (v1.1)
 * and docs/architecture/database-design.md (v1.1).
 */

export const GLOBAL_ROLES = ['super_admin', 'support_reviewer'] as const;
export type GlobalRole = (typeof GLOBAL_ROLES)[number];

export const PHARMACY_MEMBER_ROLES = ['owner', 'admin', 'staff'] as const;
export type PharmacyMemberRole = (typeof PHARMACY_MEMBER_ROLES)[number];

export const PHARMACY_STATUSES = [
  'draft',
  'pending_review',
  'needs_correction',
  'approved_active',
  're_verification_required',
  'suspended',
  'temporarily_unpublished',
  'permanently_closed',
  'rejected',
] as const;
export type PharmacyStatus = (typeof PHARMACY_STATUSES)[number];
