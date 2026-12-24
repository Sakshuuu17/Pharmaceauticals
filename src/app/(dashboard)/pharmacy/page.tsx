import type { Metadata } from 'next';
import Link from 'next/link';
import {
  requirePharmacyMembership,
  requireVerifiedUser,
} from '@/lib/auth/guards';
import { runPageGuard } from '@/lib/auth/page-guards';
import { getActivePharmacyMemberships } from '@/services/auth/session.service';
import { getPharmacyOnboardingState } from '@/services/pharmacy/onboarding.service';
import { ForbiddenView } from '@/components/auth/forbidden-view';

export const metadata: Metadata = {
  title: 'Pharmacy Dashboard — PharmaSite',
  description: 'Protected pharmacy management workspace shell.',
};

export const dynamic = 'force-dynamic';

interface PharmacyPageProps {
  searchParams: Promise<{ pharmacyId?: string }>;
}

export default async function PharmacyDashboardPage({
  searchParams,
}: PharmacyPageProps) {
  const userGuard = await runPageGuard(
    () => requireVerifiedUser(),
    '/pharmacy'
  );
  if (!userGuard.ok) {
    return <ForbiddenView message={userGuard.forbiddenMessage} />;
  }
  const context = userGuard.data;
  const memberships = await getActivePharmacyMemberships(context.userId);
  const { pharmacyId } = await searchParams;

  if (memberships.length === 0 && !pharmacyId) {
    return (
      <div className="border-border bg-background rounded-lg border p-8 text-center shadow-sm">
        <h1 className="text-foreground text-xl font-semibold">
          No Active Pharmacy Membership
        </h1>
        <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm">
          Your account is signed in, but you are not currently assigned to an
          active pharmacy. Start a new pharmacy onboarding application below.
        </p>
        <div className="mt-6">
          <Link
            href="/pharmacy/onboarding"
            className="bg-primary text-primary-foreground inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium hover:opacity-90"
          >
            Start Pharmacy Onboarding
          </Link>
        </div>
      </div>
    );
  }

  if (memberships.length > 1 && !pharmacyId) {
    return (
      <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
        <h1 className="text-foreground text-xl font-semibold">
          Select a Pharmacy Workspace
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Your account has multiple active pharmacy memberships. Choose a
          pharmacy to continue.
        </p>
        <ul className="mt-4 space-y-2">
          {memberships.map((m) => (
            <li key={m.pharmacyId}>
              <Link
                href={`/pharmacy?pharmacyId=${encodeURIComponent(m.pharmacyId)}`}
                className="border-border hover:bg-secondary flex items-center justify-between rounded-md border px-4 py-3 text-sm"
              >
                <span className="text-foreground font-medium">
                  {m.pharmacyName ?? m.pharmacyId}
                </span>
                <span className="text-muted-foreground text-xs uppercase">
                  {m.memberRole}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const scopedGuard = await runPageGuard(
    () => requirePharmacyMembership(['owner', 'admin', 'staff'], pharmacyId),
    '/pharmacy'
  );
  if (!scopedGuard.ok) {
    return (
      <ForbiddenView
        title="Pharmacy Access Denied (403)"
        message="You do not have an active membership for the requested pharmacy."
      />
    );
  }
  const scoped = scopedGuard.data;

  const { pharmacy, latestApplication } = await getPharmacyOnboardingState(
    scoped.pharmacyId
  );

  const canEditOnboarding =
    pharmacy &&
    (pharmacy.status === 'draft' || pharmacy.status === 'needs_correction') &&
    (scoped.memberRole === 'owner' || scoped.memberRole === 'admin');

  return (
    <div className="space-y-6">
      {pharmacy?.status === 'suspended' ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          This pharmacy is currently suspended. Public visibility and write
          mutations are restricted.
        </div>
      ) : null}

      {pharmacy?.status === 'needs_correction' &&
      latestApplication?.decision_note ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <p className="font-semibold">Corrections Requested by Reviewer</p>
          <p className="mt-1">{latestApplication.decision_note}</p>
        </div>
      ) : null}

      {pharmacy?.status === 'rejected' && latestApplication?.decision_note ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <p className="font-semibold">Application Rejected</p>
          <p className="mt-1">{latestApplication.decision_note}</p>
        </div>
      ) : null}

      <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-foreground text-xl font-semibold">
              {pharmacy?.display_name ?? 'Pharmacy Workspace'}
            </h1>
            <p className="text-muted-foreground mt-1 text-sm">
              Role: <span className="font-medium">{scoped.memberRole}</span> |
              Status:{' '}
              <span className="font-medium">
                {pharmacy?.status ?? 'unknown'}
              </span>
            </p>
          </div>

          {canEditOnboarding ? (
            <Link
              href={`/pharmacy/onboarding?pharmacyId=${encodeURIComponent(scoped.pharmacyId)}`}
              className="bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm font-medium hover:opacity-90"
            >
              {pharmacy.status === 'needs_correction'
                ? 'Update & Resubmit Application'
                : 'Continue Onboarding Application'}
            </Link>
          ) : null}
        </div>

        <p className="text-muted-foreground mt-4 text-sm">
          Platform approval confirms internal completeness only and does not
          constitute government or UP FSDA regulatory authorization.
        </p>
      </div>
    </div>
  );
}
