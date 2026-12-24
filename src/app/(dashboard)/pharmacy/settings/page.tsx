import type { Metadata } from 'next';
import { requirePharmacyMembership } from '@/lib/auth/guards';
import { runPageGuard } from '@/lib/auth/page-guards';
import { ForbiddenView } from '@/components/auth/forbidden-view';

export const metadata: Metadata = {
  title: 'Pharmacy Settings — PharmaSite',
  description: 'Protected nested pharmacy route placeholder.',
};

export const dynamic = 'force-dynamic';

export default async function PharmacySettingsPage() {
  const guard = await runPageGuard(
    () => requirePharmacyMembership(['owner', 'admin', 'staff']),
    '/pharmacy/settings'
  );
  if (!guard.ok) {
    return (
      <ForbiddenView
        title="Pharmacy Access Denied (403)"
        message={guard.forbiddenMessage}
      />
    );
  }
  const context = guard.data;

  return (
    <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
      <h1 className="text-foreground text-xl font-semibold">
        Pharmacy Settings (Shell)
      </h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Authenticated verified account:{' '}
        <span className="font-medium">{context.email}</span> (Role:{' '}
        <span className="font-medium">{context.memberRole}</span>). Nested
        pharmacy configuration controls will be implemented in Phase 2D.2.
      </p>
    </div>
  );
}
