'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

interface OnboardingInitialData {
  pharmacyId?: string;
  legalName?: string;
  displayName?: string;
  slug?: string;
  pharmacyType?: 'retail' | 'hospital';
  addressLine?: string;
  district?: string;
  city?: string;
  pincode?: string;
  publicPhone?: string;
  publicEmail?: string;
  status?: string;
  decisionNote?: string | null;
}

export function OnboardingForm({
  initialData,
}: {
  initialData?: OnboardingInitialData;
}) {
  const router = useRouter();
  const [pharmacyId, setPharmacyId] = useState(initialData?.pharmacyId ?? '');
  const [legalName, setLegalName] = useState(initialData?.legalName ?? '');
  const [displayName, setDisplayName] = useState(
    initialData?.displayName ?? ''
  );
  const [slug, setSlug] = useState(initialData?.slug ?? '');
  const [pharmacyType, setPharmacyType] = useState<'retail' | 'hospital'>(
    initialData?.pharmacyType ?? 'retail'
  );
  const [addressLine, setAddressLine] = useState(
    initialData?.addressLine ?? ''
  );
  const [district, setDistrict] = useState(initialData?.district ?? '');
  const [city, setCity] = useState(initialData?.city ?? '');
  const [pincode, setPincode] = useState(initialData?.pincode ?? '');
  const [publicPhone, setPublicPhone] = useState(
    initialData?.publicPhone ?? ''
  );
  const [publicEmail, setPublicEmail] = useState(
    initialData?.publicEmail ?? ''
  );
  const [attestationAccepted, setAttestationAccepted] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isLocked =
    initialData?.status === 'pending_review' ||
    initialData?.status === 'approved_active' ||
    initialData?.status === 'rejected';

  async function saveDraft(): Promise<string | null> {
    const method = pharmacyId ? 'PATCH' : 'POST';
    const response = await fetch('/api/v1/pharmacy/onboarding/draft', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(pharmacyId ? { pharmacyId } : {}),
        legalName,
        displayName,
        slug,
        pharmacyType,
        addressLine,
        district,
        city,
        pincode,
        publicPhone,
        publicEmail,
      }),
    });

    const data = (await response.json()) as {
      ok?: boolean;
      pharmacyId?: string;
      pharmacy?: { id: string };
      error?: { message?: string };
    };

    if (!response.ok || !data.ok) {
      setErrorMessage(
        data.error?.message ?? 'Unable to save pharmacy draft details.'
      );
      return null;
    }

    const savedId = data.pharmacyId ?? data.pharmacy?.id ?? pharmacyId;
    if (savedId) {
      setPharmacyId(savedId);
    }
    return savedId;
  }

  async function handleSaveDraft(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setIsSaving(true);
    try {
      const savedId = await saveDraft();
      if (savedId) {
        setStatusMessage('Draft saved.');
        router.refresh();
      }
    } catch {
      setErrorMessage('Network error while saving draft.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSubmitApplication() {
    setErrorMessage(null);
    setStatusMessage(null);
    setIsSubmitting(true);

    try {
      const savedId = await saveDraft();
      if (!savedId) {
        return;
      }

      const response = await fetch('/api/v1/pharmacy/onboarding/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pharmacyId: savedId,
          attestationAccepted,
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };

      if (!response.ok || !data.ok) {
        setErrorMessage(
          data.error?.message ?? 'Unable to submit onboarding application.'
        );
        return;
      }

      router.push(`/pharmacy?pharmacyId=${encodeURIComponent(savedId)}`);
      router.refresh();
    } catch {
      setErrorMessage('Network error while submitting application.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSaveDraft} className="space-y-6" noValidate>
      {initialData?.status === 'needs_correction' &&
      initialData.decisionNote ? (
        <div
          role="alert"
          className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <strong>Reviewer Correction Note:</strong> {initialData.decisionNote}
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMessage}
        </div>
      ) : null}

      {statusMessage ? (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          {statusMessage}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="legal-name"
            className="text-foreground block text-sm font-medium"
          >
            Legal Pharmacy Name
          </label>
          <input
            id="legal-name"
            type="text"
            required
            disabled={isLocked || isSaving || isSubmitting}
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="display-name"
            className="text-foreground block text-sm font-medium"
          >
            Public Display Name
          </label>
          <input
            id="display-name"
            type="text"
            required
            disabled={isLocked || isSaving || isSubmitting}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="pharmacy-slug"
            className="text-foreground block text-sm font-medium"
          >
            URL Slug
          </label>
          <input
            id="pharmacy-slug"
            type="text"
            required
            disabled={isLocked || isSaving || isSubmitting}
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="city-care-pharmacy-lucknow"
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="pharmacy-type"
            className="text-foreground block text-sm font-medium"
          >
            Pharmacy Type
          </label>
          <select
            id="pharmacy-type"
            disabled={isLocked || isSaving || isSubmitting}
            value={pharmacyType}
            onChange={(e) =>
              setPharmacyType(e.target.value as 'retail' | 'hospital')
            }
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
          >
            <option value="retail">Retail Pharmacy</option>
            <option value="hospital">Hospital Pharmacy</option>
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="address-line"
          className="text-foreground block text-sm font-medium"
        >
          Licensed Premises Address
        </label>
        <input
          id="address-line"
          type="text"
          required
          disabled={isLocked || isSaving || isSubmitting}
          value={addressLine}
          onChange={(e) => setAddressLine(e.target.value)}
          className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label
            htmlFor="district"
            className="text-foreground block text-sm font-medium"
          >
            District
          </label>
          <input
            id="district"
            type="text"
            required
            disabled={isLocked || isSaving || isSubmitting}
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="city"
            className="text-foreground block text-sm font-medium"
          >
            City
          </label>
          <input
            id="city"
            type="text"
            required
            disabled={isLocked || isSaving || isSubmitting}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="pincode"
            className="text-foreground block text-sm font-medium"
          >
            PIN Code
          </label>
          <input
            id="pincode"
            type="text"
            required
            disabled={isLocked || isSaving || isSubmitting}
            value={pincode}
            onChange={(e) => setPincode(e.target.value)}
            placeholder="226001"
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="public-phone"
            className="text-foreground block text-sm font-medium"
          >
            Public Contact Phone (Optional)
          </label>
          <input
            id="public-phone"
            type="text"
            disabled={isLocked || isSaving || isSubmitting}
            value={publicPhone}
            onChange={(e) => setPublicPhone(e.target.value)}
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="public-email"
            className="text-foreground block text-sm font-medium"
          >
            Public Contact Email (Optional)
          </label>
          <input
            id="public-email"
            type="email"
            disabled={isLocked || isSaving || isSubmitting}
            value={publicEmail}
            onChange={(e) => setPublicEmail(e.target.value)}
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
          />
        </div>
      </div>

      {!isLocked ? (
        <div className="border-border space-y-4 border-t pt-4">
          <label className="flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={attestationAccepted}
              onChange={(e) => setAttestationAccepted(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-muted-foreground">
              I confirm that these pharmacy details are accurate. I understand
              that PharmaSite review does not constitute government or UP FSDA
              regulatory approval.
            </span>
          </label>

          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              variant="outline"
              disabled={isSaving || isSubmitting}
            >
              {isSaving ? 'Saving draft...' : 'Save Draft'}
            </Button>
            <Button
              type="button"
              onClick={handleSubmitApplication}
              disabled={isSaving || isSubmitting}
            >
              {isSubmitting
                ? 'Submitting...'
                : initialData?.status === 'needs_correction'
                  ? 'Resubmit Application'
                  : 'Submit Application'}
            </Button>
          </div>
        </div>
      ) : null}
    </form>
  );
}
