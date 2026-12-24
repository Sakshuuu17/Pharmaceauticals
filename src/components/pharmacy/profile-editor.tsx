'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import type {
  OperatingHoursInput,
  ProfileCompletionSummary,
} from '@/lib/validation/profile';

const DAYS: Array<keyof OperatingHoursInput> = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

const DEFAULT_HOURS: OperatingHoursInput = {
  monday: { open: '09:00', close: '21:00', closed: false },
  tuesday: { open: '09:00', close: '21:00', closed: false },
  wednesday: { open: '09:00', close: '21:00', closed: false },
  thursday: { open: '09:00', close: '21:00', closed: false },
  friday: { open: '09:00', close: '21:00', closed: false },
  saturday: { open: '09:00', close: '21:00', closed: false },
  sunday: { open: '10:00', close: '14:00', closed: true },
};

interface ProfileEditorProps {
  pharmacyId: string;
  memberRole: 'owner' | 'admin' | 'staff';
  status: string;
  initialDisplayName: string;
  initialLegalName: string;
  initialAddressLine: string;
  initialCity: string;
  initialDistrict: string;
  initialPincode: string;
  initialPublicPhone: string;
  initialPublicEmail: string;
  initialDescription: string;
  initialOperatingHours: OperatingHoursInput | null;
  initialCompletion: ProfileCompletionSummary;
}

export function ProfileEditor(props: ProfileEditorProps) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(props.initialDisplayName);
  const [publicPhone, setPublicPhone] = useState(props.initialPublicPhone);
  const [publicEmail, setPublicEmail] = useState(props.initialPublicEmail);
  const [description, setDescription] = useState(props.initialDescription);
  const [operatingHours, setOperatingHours] = useState<OperatingHoursInput>(
    props.initialOperatingHours ?? DEFAULT_HOURS
  );
  const [completion, setCompletion] = useState<ProfileCompletionSummary>(
    props.initialCompletion
  );

  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const canEdit =
    (props.memberRole === 'owner' || props.memberRole === 'admin') &&
    props.status !== 'suspended' &&
    props.status !== 'permanently_closed' &&
    props.status !== 'rejected';

  function updateDay(
    day: keyof OperatingHoursInput,
    field: 'open' | 'close' | 'closed',
    value: string | boolean
  ) {
    setOperatingHours((prev) => ({
      ...prev,
      [day]: {
        ...prev[day],
        [field]: value,
      },
    }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSaving(true);

    try {
      const response = await fetch('/api/v1/pharmacy/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pharmacyId: props.pharmacyId,
          displayName,
          publicPhone,
          publicEmail,
          description,
          operatingHours,
        }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        completion?: ProfileCompletionSummary;
        error?: { message?: string };
      };

      if (!response.ok || !data.ok) {
        setErrorMessage(
          data.error?.message ?? 'Unable to save pharmacy profile.'
        );
        return;
      }

      if (data.completion) {
        setCompletion(data.completion);
      }
      setSuccessMessage('Pharmacy profile updated.');
      router.refresh();
    } catch {
      setErrorMessage('Network error while saving profile.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-border bg-secondary/40 rounded-lg border p-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-foreground font-medium">
            Profile Completion
          </span>
          <span className="text-primary font-semibold">
            {completion.percentage}%
          </span>
        </div>
        {completion.missingFields.length > 0 ? (
          <p className="text-muted-foreground mt-1 text-xs">
            Missing: {completion.missingFields.join(', ')}
          </p>
        ) : null}
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            {errorMessage}
          </div>
        ) : null}

        {successMessage ? (
          <div
            role="status"
            className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900"
          >
            {successMessage}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="profile-display-name"
            className="text-foreground block text-sm font-medium"
          >
            Public Display Name
          </label>
          <input
            id="profile-display-name"
            type="text"
            required
            disabled={!canEdit || isSaving}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-60"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="profile-phone"
              className="text-foreground block text-sm font-medium"
            >
              Public Contact Phone
            </label>
            <input
              id="profile-phone"
              type="text"
              disabled={!canEdit || isSaving}
              value={publicPhone}
              onChange={(e) => setPublicPhone(e.target.value)}
              className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-email"
              className="text-foreground block text-sm font-medium"
            >
              Public Contact Email
            </label>
            <input
              id="profile-email"
              type="email"
              disabled={!canEdit || isSaving}
              value={publicEmail}
              onChange={(e) => setPublicEmail(e.target.value)}
              className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-60"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="profile-description"
            className="text-foreground block text-sm font-medium"
          >
            Pharmacy Description
          </label>
          <textarea
            id="profile-description"
            rows={3}
            disabled={!canEdit || isSaving}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-60"
            placeholder="Brief public description of pharmacy services and availability..."
          />
        </div>

        <div className="space-y-2">
          <p className="text-foreground text-sm font-medium">Business Hours</p>
          <div className="space-y-2">
            {DAYS.map((day) => (
              <div
                key={day}
                className="border-border flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 text-sm"
              >
                <span className="w-24 font-medium capitalize">{day}</span>
                <label className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    disabled={!canEdit || isSaving}
                    checked={operatingHours[day].closed}
                    onChange={(e) => updateDay(day, 'closed', e.target.checked)}
                  />
                  <span>Closed</span>
                </label>
                {!operatingHours[day].closed ? (
                  <>
                    <input
                      type="time"
                      aria-label={`${day} open time`}
                      disabled={!canEdit || isSaving}
                      value={operatingHours[day].open}
                      onChange={(e) => updateDay(day, 'open', e.target.value)}
                      className="border-border rounded border px-2 py-1 text-xs"
                    />
                    <span>to</span>
                    <input
                      type="time"
                      aria-label={`${day} close time`}
                      disabled={!canEdit || isSaving}
                      value={operatingHours[day].close}
                      onChange={(e) => updateDay(day, 'close', e.target.value)}
                      className="border-border rounded border px-2 py-1 text-xs"
                    />
                  </>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        {canEdit ? (
          <Button type="submit" disabled={isSaving}>
            {isSaving ? 'Saving profile...' : 'Save Profile'}
          </Button>
        ) : (
          <p className="text-muted-foreground text-xs">
            Profile editing is restricted for your current role or pharmacy
            status.
          </p>
        )}
      </form>

      <div className="border-border border-t pt-5">
        <h2 className="text-foreground text-base font-semibold">
          Protected Legal Identity (Read-Only)
        </h2>
        <p className="text-muted-foreground mt-1 text-xs">
          Legal name and licensed premises address cannot be altered directly
          without platform re-verification.
        </p>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Legal Name</dt>
            <dd className="text-foreground font-medium">
              {props.initialLegalName}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Licensed Address</dt>
            <dd className="text-foreground font-medium">
              {props.initialAddressLine}, {props.initialCity},{' '}
              {props.initialDistrict} - {props.initialPincode}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
