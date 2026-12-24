import type { Metadata } from 'next';
import Link from 'next/link';
import { requireGlobalRole } from '@/lib/auth/guards';
import { runPageGuard } from '@/lib/auth/page-guards';
import { listAdminApplications } from '@/services/pharmacy/onboarding.service';
import { ForbiddenView } from '@/components/auth/forbidden-view';

export const metadata: Metadata = {
  title: 'Pharmacy Applications — Super Admin — PharmaSite',
  description: 'Review submitted pharmacy onboarding applications.',
};

export const dynamic = 'force-dynamic';

export default async function AdminApplicationsPage() {
  const guard = await runPageGuard(
    () => requireGlobalRole('super_admin'),
    '/admin/applications'
  );
  if (!guard.ok) {
    return (
      <ForbiddenView
        title="Super Admin Access Required (403)"
        message={guard.forbiddenMessage}
      />
    );
  }

  const { items } = await listAdminApplications({ page: 1, pageSize: 25 });

  return (
    <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
      <div className="mb-6">
        <h1 className="text-foreground text-xl font-semibold">
          Pharmacy Applications
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Review submitted onboarding applications. Platform approval does not
          imply government or FSDA regulatory authorization.
        </p>
      </div>

      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No applications have been submitted yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-border text-muted-foreground border-b">
                <th className="py-2 pr-4 font-medium">Pharmacy</th>
                <th className="py-2 pr-4 font-medium">Location</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">Submitted</th>
                <th className="py-2 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const pharm = Array.isArray(item.pharmacies)
                  ? item.pharmacies[0]
                  : item.pharmacies;
                return (
                  <tr key={item.id} className="border-border border-b">
                    <td className="text-foreground py-3 pr-4 font-medium">
                      {pharm?.display_name ?? item.pharmacy_id}
                    </td>
                    <td className="text-muted-foreground py-3 pr-4">
                      {pharm ? `${pharm.city}, ${pharm.district}` : '—'}
                    </td>
                    <td className="py-3 pr-4">{item.status}</td>
                    <td className="text-muted-foreground py-3 pr-4">
                      {new Date(item.submitted_at).toLocaleDateString()}
                    </td>
                    <td className="py-3">
                      <Link
                        href={`/admin/applications/${encodeURIComponent(item.id)}`}
                        className="text-primary font-medium hover:underline"
                      >
                        Review
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
