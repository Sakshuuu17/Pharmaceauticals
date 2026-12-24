import type { Metadata } from 'next';
import { requirePharmacyMembership } from '@/lib/auth/guards';
import { runPageGuard } from '@/lib/auth/page-guards';
import { listPharmacyDocuments } from '@/services/pharmacy/document.service';
import { ForbiddenView } from '@/components/auth/forbidden-view';
import { DocumentManager } from '@/components/pharmacy/document-manager';

export const metadata: Metadata = {
  title: 'Pharmacy Documents — PharmaSite',
  description: 'Upload and manage private pharmacy verification documents.',
};

export const dynamic = 'force-dynamic';

interface DocumentsPageProps {
  searchParams: Promise<{ pharmacyId?: string }>;
}

export default async function PharmacyDocumentsPage({
  searchParams,
}: DocumentsPageProps) {
  const { pharmacyId } = await searchParams;
  const guard = await runPageGuard(
    () => requirePharmacyMembership(['owner', 'admin'], pharmacyId),
    '/pharmacy/documents'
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
  const documents = await listPharmacyDocuments(scoped.pharmacyId);

  return (
    <div className="border-border bg-background rounded-lg border p-6 shadow-sm">
      <div className="mb-6">
        <h1 className="text-foreground text-xl font-semibold">
          Pharmacy Documents
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Private verification evidence (role:{' '}
          <span className="font-medium">{scoped.memberRole}</span>). Platform
          document review does not imply government or FSDA regulatory approval.
        </p>
      </div>

      <DocumentManager
        pharmacyId={scoped.pharmacyId}
        canUpload={
          scoped.memberRole === 'owner' || scoped.memberRole === 'admin'
        }
        initialDocuments={documents}
      />
    </div>
  );
}
