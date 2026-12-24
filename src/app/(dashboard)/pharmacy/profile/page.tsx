import type { Metadata } from 'next';
import { requirePharmacyMembership } from '@/lib/auth/guards';
import { runPageGuard } from '@/lib/auth/page-guards';
import {
  operatingHoursSchema,
  type OperatingHoursInput,
} from '@/lib/validation/profile';
import { getPharmacyProfile } from '@/services/pharmacy/profile.service';
import { ForbiddenView } from '@/components/auth/forbidden-view';
import { ProfileEditor } from '@/components/pharmacy/profile-editor';

export const metadata: Metadata = {
  title: 'Pharmacy Profile — PharmaSite',
  description: 'Manage your pharmacy public display details and hours.',
};

export const dynamic = 'force-dynamic';

interface ProfilePageProps {
  searchParams: Promise<{ pharmacyId?: string }>;
}

export default async function PharmacyProfilePage({
  searchParams,
}: ProfilePageProps) {
  const { pharmacyId } = await searchParams;
  const guard = await runPageGuard(
    () => requirePharmacyMembership(['owner', 'admin', 'staff'], pharmacyId),
    '/pharmacy/profile'
  );
  if (!guard.ok) {
    return (
      <ForbiddenView
        title="Pharmacy Access Denied (403)"
        message={guard.forbiddenMessage}
      />
    );
  }

  const scoped = guard.data;
  const { pharmacy, completion } = await getPharmacyProfile(scoped.pharmacyId);
  const parsedHours = operatingHoursSchema.safeParse(pharmacy.operating_hours);
  const initialOperatingHours: OperatingHoursInput | null = parsedHours.success
    ? parsedHours.data
    : null;

  return (
    <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
      <div className="mb-6">
        <h1 className="text-foreground text-xl font-semibold">
          Pharmacy Profile Management
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Status: <span className="font-medium">{pharmacy.status}</span> | Role:{' '}
          <span className="font-medium">{scoped.memberRole}</span>
        </p>
      </div>

      <ProfileEditor
        pharmacyId={pharmacy.id}
        memberRole={scoped.memberRole}
        status={pharmacy.status}
        initialDisplayName={pharmacy.display_name}
        initialLegalName={pharmacy.legal_name}
        initialAddressLine={pharmacy.address_line}
        initialCity={pharmacy.city}
        initialDistrict={pharmacy.district}
        initialPincode={pharmacy.pincode}
        initialPublicPhone={pharmacy.public_phone ?? ''}
        initialPublicEmail={pharmacy.public_email ?? ''}
        initialDescription={pharmacy.description ?? ''}
        initialOperatingHours={initialOperatingHours}
        initialCompletion={completion}
      />
    </div>
  );
}
