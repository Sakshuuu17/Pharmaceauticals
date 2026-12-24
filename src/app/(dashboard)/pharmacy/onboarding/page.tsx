import type { Metadata } from 'next';
import {
  requirePharmacyMembership,
  requireVerifiedUser,
} from '@/lib/auth/guards';
import { runPageGuard } from '@/lib/auth/page-guards';
import { getPharmacyOnboardingState } from '@/services/pharmacy/onboarding.service';
import { ForbiddenView } from '@/components/auth/forbidden-view';
import { OnboardingForm } from '@/components/pharmacy/onboarding-form';

export const metadata: Metadata = {
  title: 'Pharmacy Onboarding — PharmaSite',
  description: 'Create or submit a PharmaSite pharmacy onboarding application.',
};

export const dynamic = 'force-dynamic';

interface OnboardingPageProps {
  searchParams: Promise<{ pharmacyId?: string }>;
}

export default async function PharmacyOnboardingPage({
  searchParams,
}: OnboardingPageProps) {
  const userGuard = await runPageGuard(
    () => requireVerifiedUser(),
    '/pharmacy/onboarding'
  );
  if (!userGuard.ok) {
    return <ForbiddenView message={userGuard.forbiddenMessage} />;
  }

  const { pharmacyId } = await searchParams;
  let initialData: Parameters<typeof OnboardingForm>[0]['initialData'];

  if (pharmacyId) {
    const memberGuard = await runPageGuard(
      () => requirePharmacyMembership(['owner', 'admin'], pharmacyId),
      `/pharmacy/onboarding?pharmacyId=${encodeURIComponent(pharmacyId)}`
    );
    if (!memberGuard.ok) {
      return (
        <ForbiddenView
          title="Pharmacy Access Denied (403)"
          message="You do not have permission to manage this pharmacy onboarding draft."
        />
      );
    }

    const { pharmacy, latestApplication } = await getPharmacyOnboardingState(
      memberGuard.data.pharmacyId
    );
    if (pharmacy) {
      initialData = {
        pharmacyId: pharmacy.id,
        legalName: pharmacy.legal_name,
        displayName: pharmacy.display_name,
        slug: pharmacy.slug,
        pharmacyType: pharmacy.pharmacy_type,
        addressLine: pharmacy.address_line,
        district: pharmacy.district,
        city: pharmacy.city,
        pincode: pharmacy.pincode,
        publicPhone: pharmacy.public_phone ?? '',
        publicEmail: pharmacy.public_email ?? '',
        status: pharmacy.status,
        decisionNote: latestApplication?.decision_note,
      };
    }
  }

  return (
    <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
      <div className="mb-6 space-y-1">
        <h1 className="text-foreground text-xl font-semibold">
          Pharmacy Onboarding Application
        </h1>
        <p className="text-muted-foreground text-sm">
          Submit your pharmacy details for platform completeness review.
        </p>
      </div>

      <OnboardingForm initialData={initialData} />
    </div>
  );
}
