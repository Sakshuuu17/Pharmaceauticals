'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

interface AdminDocItem {
  id: string;
  pharmacy_id: string;
  doc_category: string;
  mime_type: string;
  size_bytes: number;
  review_status: string;
  scan_status: string;
  review_note: string | null;
  pharmacies:
    | { display_name: string; slug: string }
    | Array<{ display_name: string; slug: string }>
    | null;
}

export function DocumentReviewTable({ items }: { items: AdminDocItem[] }) {
  const router = useRouter();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSignedPreview(documentId: string) {
    setErrorMessage(null);
    const res = await fetch(
      `/api/v1/admin/documents/${encodeURIComponent(documentId)}/signed-url`
    );
    const data = (await res.json()) as {
      signedUrl?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.signedUrl) {
      setErrorMessage(data.error?.message ?? 'Unable to generate signed URL.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  async function handleReview(
    documentId: string,
    reviewStatus: 'approved' | 'rejected' | 'replacement_required'
  ) {
    setErrorMessage(null);
    setBusyId(documentId);
    try {
      const res = await fetch(
        `/api/v1/admin/documents/${encodeURIComponent(documentId)}/review`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reviewStatus,
            reviewNote: notes[documentId] ?? '',
          }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !data.ok) {
        setErrorMessage(
          data.error?.message ?? 'Unable to record document review.'
        );
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handlePromote(documentId: string) {
    setErrorMessage(null);
    setBusyId(documentId);
    try {
      const res = await fetch(
        `/api/v1/admin/documents/${encodeURIComponent(documentId)}/promote`,
        { method: 'POST' }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !data.ok) {
        setErrorMessage(data.error?.message ?? 'Unable to promote document.');
        return;
      }
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {errorMessage}
        </div>
      ) : null}

      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No private documents awaiting review.
        </p>
      ) : (
        <div className="space-y-4">
          {items.map((doc) => {
            const pharm = Array.isArray(doc.pharmacies)
              ? doc.pharmacies[0]
              : doc.pharmacies;
            return (
              <div
                key={doc.id}
                className="border-border space-y-3 rounded-lg border p-4 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-foreground font-semibold">
                      {pharm?.display_name ?? doc.pharmacy_id} —{' '}
                      {doc.doc_category}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      Status: {doc.review_status} | AV Scan: {doc.scan_status} |{' '}
                      {doc.mime_type} ({Math.ceil(doc.size_bytes / 1024)} KB)
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleSignedPreview(doc.id)}
                  >
                    Signed Preview (5m)
                  </Button>
                </div>

                {doc.review_status === 'pending_review' ? (
                  <div className="space-y-2 pt-2">
                    <input
                      type="text"
                      aria-label={`Review note for ${doc.id}`}
                      placeholder="Review note (required for reject/replace)"
                      value={notes[doc.id] ?? ''}
                      onChange={(e) =>
                        setNotes((prev) => ({
                          ...prev,
                          [doc.id]: e.target.value,
                        }))
                      }
                      className="border-border bg-background w-full rounded-md border px-3 py-1.5 text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === doc.id}
                        onClick={() => handleReview(doc.id, 'approved')}
                      >
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === doc.id}
                        onClick={() =>
                          handleReview(doc.id, 'replacement_required')
                        }
                      >
                        Request Replacement
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="border-red-300 text-red-700 hover:bg-red-50"
                        disabled={busyId === doc.id}
                        onClick={() => handleReview(doc.id, 'rejected')}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ) : doc.review_status === 'approved' &&
                  doc.doc_category === 'storefront_image_pending' ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyId === doc.id}
                    onClick={() => handlePromote(doc.id)}
                  >
                    Promote to Public Media
                  </Button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
