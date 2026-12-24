'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

interface DocumentItem {
  id: string;
  doc_category: string;
  mime_type: string;
  size_bytes: number;
  review_status: string;
  scan_status: string;
  review_note: string | null;
  expires_on: string | null;
  created_at: string;
}

interface DocumentManagerProps {
  pharmacyId: string;
  canUpload: boolean;
  initialDocuments: DocumentItem[];
}

export function DocumentManager({
  pharmacyId,
  canUpload,
  initialDocuments,
}: DocumentManagerProps) {
  const router = useRouter();
  const [docCategory, setDocCategory] = useState('licence_scan');
  const [expiresOn, setExpiresOn] = useState('');
  const [replaceId, setReplaceId] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!file) {
      setErrorMessage('Please select a PDF, JPEG, or PNG file.');
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('pharmacyId', pharmacyId);
      formData.append('docCategory', docCategory);
      if (expiresOn) {
        formData.append('expiresOn', expiresOn);
      }
      if (replaceId) {
        formData.append('replaceDocumentId', replaceId);
      }
      formData.append('file', file);

      const res = await fetch('/api/v1/pharmacy/documents/upload', {
        method: 'POST',
        body: formData,
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };

      if (!res.ok || !data.ok) {
        setErrorMessage(
          data.error?.message ?? 'Document upload failed validation.'
        );
        return;
      }

      setSuccessMessage('Document uploaded to private storage for review.');
      setFile(null);
      setReplaceId('');
      router.refresh();
    } catch {
      setErrorMessage('Network error while uploading document.');
    } finally {
      setIsUploading(false);
    }
  }

  async function handlePreview(documentId: string) {
    setErrorMessage(null);
    const res = await fetch(
      `/api/v1/pharmacy/documents/${encodeURIComponent(documentId)}/signed-url`
    );
    const data = (await res.json()) as {
      signedUrl?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.signedUrl) {
      setErrorMessage(
        data.error?.message ?? 'Unable to open temporary document preview.'
      );
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="space-y-8">
      {canUpload ? (
        <form
          onSubmit={handleUpload}
          className="border-border bg-secondary/20 space-y-4 rounded-lg border p-5"
          noValidate
        >
          <h2 className="text-foreground text-base font-semibold">
            Upload Private Verification Document
          </h2>
          <p className="text-muted-foreground text-xs">
            Accepted formats: PDF, JPEG, or PNG (max 5 MB; storefront images max
            2 MB). Uploaded files remain private and are never automatically
            marked verified or published.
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

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="doc-category"
                className="text-foreground block text-sm font-medium"
              >
                Document Category
              </label>
              <select
                id="doc-category"
                disabled={isUploading}
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm"
              >
                <option value="licence_scan">Drug Licence Scan</option>
                <option value="storefront_image_pending">
                  Storefront Image (Pending Review)
                </option>
                <option value="ownership_proof">Ownership Proof</option>
                <option value="other">Other Supporting Document</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="doc-expires"
                className="text-foreground block text-sm font-medium"
              >
                Expiry / Retention Date (Optional)
              </label>
              <input
                id="doc-expires"
                type="date"
                disabled={isUploading}
                value={expiresOn}
                onChange={(e) => setExpiresOn(e.target.value)}
                className="border-border bg-background text-foreground w-full rounded-md border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="doc-file"
              className="text-foreground block text-sm font-medium"
            >
              Select File
            </label>
            <input
              id="doc-file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              disabled={isUploading}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="text-foreground block w-full text-sm"
            />
          </div>

          {replaceId ? (
            <p className="text-xs text-amber-800">
              Replacing document ID: {replaceId}{' '}
              <button
                type="button"
                onClick={() => setReplaceId('')}
                className="underline"
              >
                Cancel replacement
              </button>
            </p>
          ) : null}

          <Button type="submit" disabled={isUploading}>
            {isUploading ? 'Validating & Uploading...' : 'Upload Document'}
          </Button>
        </form>
      ) : null}

      <div className="space-y-3">
        <h2 className="text-foreground text-base font-semibold">
          Uploaded Documents
        </h2>
        {initialDocuments.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No documents uploaded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-border text-muted-foreground border-b">
                  <th className="py-2 pr-4 font-medium">Category</th>
                  <th className="py-2 pr-4 font-medium">Type / Size</th>
                  <th className="py-2 pr-4 font-medium">Review Status</th>
                  <th className="py-2 pr-4 font-medium">AV Scan</th>
                  <th className="py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {initialDocuments.map((doc) => (
                  <tr key={doc.id} className="border-border border-b">
                    <td className="py-3 pr-4 font-medium">
                      {doc.doc_category}
                      {doc.review_note ? (
                        <p className="text-muted-foreground mt-0.5 text-xs font-normal">
                          Note: {doc.review_note}
                        </p>
                      ) : null}
                    </td>
                    <td className="text-muted-foreground py-3 pr-4">
                      {doc.mime_type} ({Math.ceil(doc.size_bytes / 1024)} KB)
                    </td>
                    <td className="py-3 pr-4">{doc.review_status}</td>
                    <td className="text-muted-foreground py-3 pr-4 text-xs">
                      {doc.scan_status}
                    </td>
                    <td className="space-x-3 py-3">
                      <button
                        type="button"
                        onClick={() => handlePreview(doc.id)}
                        className="text-primary text-xs font-medium hover:underline"
                      >
                        Signed Preview
                      </button>
                      {canUpload ? (
                        <button
                          type="button"
                          onClick={() => {
                            setReplaceId(doc.id);
                            setDocCategory(doc.doc_category);
                          }}
                          className="text-muted-foreground text-xs font-medium hover:underline"
                        >
                          Replace
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
