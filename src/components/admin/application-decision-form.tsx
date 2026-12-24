'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

interface ApplicationDecisionFormProps {
  applicationId: string;
  currentStatus: string;
}

export function ApplicationDecisionForm({
  applicationId,
  currentStatus,
}: ApplicationDecisionFormProps) {
  const router = useRouter();
  const [decisionNote, setDecisionNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isPending = currentStatus === 'pending_review';

  async function submitDecision(
    decision: 'approved_active' | 'needs_correction' | 'rejected'
  ) {
    setErrorMessage(null);
    setSuccessMessage(null);

    if (
      (decision === 'needs_correction' || decision === 'rejected') &&
      decisionNote.trim().length < 5
    ) {
      setErrorMessage(
        'Please enter a clear decision note (at least 5 characters) before requesting corrections or rejecting.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(
        `/api/v1/admin/applications/${encodeURIComponent(applicationId)}/decision`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision,
            decisionNote,
          }),
        }
      );

      const data = (await response.json()) as {
        ok?: boolean;
        status?: string;
        error?: { message?: string };
      };

      if (!response.ok || !data.ok) {
        setErrorMessage(
          data.error?.message ?? 'Unable to record review decision.'
        );
        return;
      }

      setSuccessMessage(`Application status updated to '${data.status}'.`);
      router.refresh();
    } catch {
      setErrorMessage('Network error while recording decision.');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isPending) {
    return (
      <div className="border-border bg-secondary/40 rounded-md border p-4 text-sm">
        This application has already been decided (status:{' '}
        <span className="font-medium">{currentStatus}</span>).
      </div>
    );
  }

  return (
    <div className="border-border space-y-4 border-t pt-6">
      <h2 className="text-foreground text-base font-semibold">
        Super Admin Review Decision
      </h2>
      <p className="text-muted-foreground text-xs">
        Platform approval confirms completeness only and does not constitute
        government or UP FSDA regulatory approval.
      </p>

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
          htmlFor="decision-note"
          className="text-foreground block text-sm font-medium"
        >
          Decision Note (required for corrections or rejection)
        </label>
        <textarea
          id="decision-note"
          rows={3}
          disabled={isSubmitting}
          value={decisionNote}
          onChange={(e) => setDecisionNote(e.target.value)}
          className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm disabled:opacity-50"
          placeholder="Specify any missing details or review notes..."
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={isSubmitting}
          onClick={() => submitDecision('approved_active')}
        >
          Approve Application
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={() => submitDecision('needs_correction')}
        >
          Request Corrections
        </Button>
        <Button
          type="button"
          variant="outline"
          className="border-red-300 text-red-700 hover:bg-red-50"
          disabled={isSubmitting}
          onClick={() => submitDecision('rejected')}
        >
          Reject Application
        </Button>
      </div>
    </div>
  );
}
