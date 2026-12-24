import type { Metadata } from 'next';
import { requireVerifiedUser } from '@/lib/auth/guards';

export const metadata: Metadata = {
  title: 'Pharmacy Settings — PharmaSite',
  description: 'Protected nested pharmacy route placeholder.',
};

export const dynamic = 'force-dynamic';

export default async function PharmacySettingsPage() {
  const context = await requireVerifiedUser();

  return (
    <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
      <h1 className="text-foreground text-xl font-semibold">
        Pharmacy Settings (Shell)
      </h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Authenticated verified account:{' '}
        <span className="font-medium">{context.email}</span>. Nested pharmacy
        configuration controls will be implemented in Phase 2D.
      </p>
    </div>
  );
}
