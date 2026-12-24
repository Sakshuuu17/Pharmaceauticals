import type { Metadata } from 'next';
import { requireGlobalRole } from '@/lib/auth/guards';
import { runPageGuard } from '@/lib/auth/page-guards';
import { listAdminDocuments } from '@/services/pharmacy/document.service';
import { ForbiddenView } from '@/components/auth/forbidden-view';
import { DocumentReviewTable } from '@/components/admin/document-review-table';

export const metadata: Metadata = {
  title: 'Document Review — Super Admin — PharmaSite',
  description: 'Review uploaded pharmacy verification documents.',
};

export const dynamic = 'force-dynamic';

export default async function AdminDocumentsPage() {
  const guard = await runPageGuard(
    () => requireGlobalRole('super_admin'),
    '/admin/documents'
  );
  if (!guard.ok) {
    return (
      <ForbiddenView
        title="Super Admin Access Required (403)"
        message={guard.forbiddenMessage}
      />
    );
  }

  const { items } = await listAdminDocuments({ page: 1, pageSize: 25 });

  return (
    <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
      <div className="mb-6">
        <h1 className="text-foreground text-xl font-semibold">
          Document Review Queue
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Platform document review confirms completeness only and does not
          constitute government or UP FSDA verification.
        </p>
      </div>

      <DocumentReviewTable items={items} />
    </div>
  );
}
