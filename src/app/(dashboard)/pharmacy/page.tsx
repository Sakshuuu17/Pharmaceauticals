import type { Metadata } from 'next';
import Link from 'next/link';
import {
  requirePharmacyMembership,
  requireVerifiedUser,
} from '@/lib/auth/guards';
import { ApiError } from '@/lib/http/errors';
import { getActivePharmacyMemberships } from '@/services/auth/session.service';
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
  const context = await requireVerifiedUser();
  const memberships = await getActivePharmacyMemberships(context.userId);
  const { pharmacyId } = await searchParams;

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

  let scoped;
  try {
    scoped = await requirePharmacyMembership(
      ['owner', 'admin', 'staff'],
      pharmacyId
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) {
      return (
        <ForbiddenView
          title="Pharmacy Access Denied (403)"
          message="You do not have an active membership for the requested pharmacy."
        />
      );
    }
    throw err;
  }

  const activeMembership = memberships.find(
    (m) => m.pharmacyId === scoped.pharmacyId
  );

  return (
    <div className="space-y-6">
      {activeMembership?.pharmacyStatus === 'suspended' ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          This pharmacy is currently suspended. Public visibility and write
          mutations are restricted.
        </div>
      ) : null}

      <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
        <h1 className="text-foreground text-xl font-semibold">
          {activeMembership?.pharmacyName ?? 'Pharmacy Workspace'}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Role: <span className="font-medium">{scoped.memberRole}</span> |
          Status:{' '}
          <span className="font-medium">
            {activeMembership?.pharmacyStatus ?? 'unknown'}
          </span>
        </p>
        <p className="text-muted-foreground mt-4 text-sm">
          Protected pharmacy dashboard foundation (Phase 2C.3). Business modules
          (profile, licences, pharmacists, medicines, and stock updates) will be
          implemented in Phase 2D–2E.
        </p>
      </div>
    </div>
  );
}
