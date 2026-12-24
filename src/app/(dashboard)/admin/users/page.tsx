import type { Metadata } from 'next';
import { requireGlobalRole } from '@/lib/auth/guards';

export const metadata: Metadata = {
  title: 'Admin Users — PharmaSite',
  description: 'Protected nested Super Admin route placeholder.',
};

export const dynamic = 'force-dynamic';

export default async function AdminUsersPage() {
  const context = await requireGlobalRole('super_admin');

  return (
    <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
      <h1 className="text-foreground text-xl font-semibold">
        User &amp; Role Management (Shell)
      </h1>
      <p className="text-muted-foreground mt-2 text-sm">
        Authorized Super Admin:{' '}
        <span className="font-medium">{context.email}</span>. User role
        administration will be implemented in Phase 2F.
      </p>
    </div>
  );
}
