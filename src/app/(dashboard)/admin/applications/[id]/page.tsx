import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireGlobalRole } from '@/lib/auth/guards';
import { runPageGuard } from '@/lib/auth/page-guards';
import { ApiError } from '@/lib/http/errors';
import { uuidSchema } from '@/lib/validation/common';
import { getAdminApplicationDetail } from '@/services/pharmacy/onboarding.service';
import { ForbiddenView } from '@/components/auth/forbidden-view';
import { ApplicationDecisionForm } from '@/components/admin/application-decision-form';

export const metadata: Metadata = {
  title: 'Review Application — Super Admin — PharmaSite',
  description: 'Inspect and decide a pharmacy onboarding application.',
};

export const dynamic = 'force-dynamic';

export default async function AdminApplicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const guard = await runPageGuard(
    () => requireGlobalRole('super_admin'),
    `/admin/applications/${id}`
  );
  if (!guard.ok) {
    return (
      <ForbiddenView
        title="Super Admin Access Required (403)"
        message={guard.forbiddenMessage}
      />
    );
  }

  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    notFound();
  }

  let application;
  try {
    application = await getAdminApplicationDetail(parsedId.data);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      notFound();
    }
    throw err;
  }
  const pharmacy = Array.isArray(application.pharmacies)
    ? application.pharmacies[0]
    : application.pharmacies;

  return (
    <div className="border-border bg-background space-y-6 rounded-lg border p-6 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href="/admin/applications"
            className="text-primary text-xs font-medium hover:underline"
          >
            &larr; Back to Applications
          </Link>
          <h1 className="text-foreground mt-2 text-xl font-semibold">
            {pharmacy?.display_name ?? 'Application Detail'}
          </h1>
          <p className="text-muted-foreground text-sm">
            Application ID: {application.id} | Status:{' '}
            <span className="font-medium">{application.status}</span>
          </p>
        </div>
      </div>

      {pharmacy ? (
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Legal Name</dt>
            <dd className="text-foreground font-medium">
              {pharmacy.legal_name}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Slug</dt>
            <dd className="text-foreground font-medium">{pharmacy.slug}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Type</dt>
            <dd className="text-foreground font-medium">
              {pharmacy.pharmacy_type}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Address</dt>
            <dd className="text-foreground font-medium">
              {pharmacy.address_line}, {pharmacy.city}, {pharmacy.district} -{' '}
              {pharmacy.pincode}
            </dd>
          </div>
        </dl>
      ) : null}

      <ApplicationDecisionForm
        applicationId={application.id}
        currentStatus={application.status}
      />
    </div>
  );
}
