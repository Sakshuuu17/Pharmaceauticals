import { ApiError } from '@/lib/http/errors';
import type { PharmacyStatus } from '@/types/roles';

export type TransitionActor = 'applicant' | 'super_admin';

const APPLICANT_TRANSITIONS: Partial<Record<PharmacyStatus, PharmacyStatus[]>> =
  {
    draft: ['pending_review'],
    needs_correction: ['pending_review'],
  };

const SUPER_ADMIN_TRANSITIONS: Partial<
  Record<PharmacyStatus, PharmacyStatus[]>
> = {
  pending_review: ['approved_active', 'needs_correction', 'rejected'],
  re_verification_required: ['approved_active', 'needs_correction', 'rejected'],
};

/**
 * Validates that a pharmacy onboarding status transition is permitted for the actor.
 * Throws `409 INVALID_STATUS_TRANSITION` on invalid or repeated transitions.
 */
export function assertOnboardingTransition(
  fromStatus: PharmacyStatus,
  toStatus: PharmacyStatus,
  actor: TransitionActor
): void {
  const table =
    actor === 'applicant' ? APPLICANT_TRANSITIONS : SUPER_ADMIN_TRANSITIONS;
  const allowed = table[fromStatus] ?? [];

  if (!allowed.includes(toStatus)) {
    throw new ApiError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Transition from '${fromStatus}' to '${toStatus}' is not permitted.`
    );
  }
}

export function isDraftEditableStatus(status: PharmacyStatus): boolean {
  return status === 'draft' || status === 'needs_correction';
}
