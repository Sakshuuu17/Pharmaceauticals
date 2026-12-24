import type { Metadata } from 'next';
import { requireGlobalRole } from '@/lib/auth/guards';

export const metadata: Metadata = {
  title: 'Super Admin — PharmaSite',
  description: 'Protected Super Admin workspace shell.',
};

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const context = await requireGlobalRole('super_admin');

  return (
    <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
      <h1 className="text-foreground text-xl font-semibold">
        Super Admin Workspace (Shell)
      </h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Verified Super Admin:{' '}
        <span className="font-medium">{context.email}</span>. Platform
        moderation, pharmacy approvals, and audit log tools will be implemented
        in Phase 2F.
      </p>
    </div>
  );
}
