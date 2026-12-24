import 'server-only';
import { randomUUID } from 'node:crypto';
import type {
  AuthenticatedContext,
  PharmacyScopedContext,
} from '@/lib/auth/guards';
import { ApiError } from '@/lib/http/errors';
import { validateUploadedDocumentBytes } from '@/lib/security/file-validation';
import {
  defaultMalwareScanner,
  type MalwareScanner,
} from '@/lib/security/malware-scanner';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type {
  DocumentReviewInput,
  DocumentUploadMetaInput,
} from '@/lib/validation/documents';
import { hashClientIp, recordAuditEvent } from '@/services/audit/audit.service';
import type { Database } from '@/types/database';

type DocumentRow = Database['public']['Tables']['documents']['Row'];

export const SIGNED_URL_EXPIRY_SECONDS = 300;

export async function uploadPrivateDocument(
  context: PharmacyScopedContext,
  meta: DocumentUploadMetaInput,
  fileParams: { fileName: string; declaredMime: string; bytes: Uint8Array },
  ipAddress: string,
  scanner: MalwareScanner = defaultMalwareScanner
): Promise<{ document: DocumentRow }> {
  await recordAuditEvent({
    action: 'document.upload.initiated',
    actorUserId: context.userId,
    actorRole: context.memberRole,
    entityType: 'documents',
    pharmacyId: context.pharmacyId,
    ipAddress,
    summary: { docCategory: meta.docCategory },
  });

  let validated;
  try {
    validated = validateUploadedDocumentBytes({
      fileName: fileParams.fileName,
      declaredMime: fileParams.declaredMime,
      docCategory: meta.docCategory,
      bytes: fileParams.bytes,
    });
  } catch (err) {
    await recordAuditEvent({
      action: 'document.upload.validation_failed',
      actorUserId: context.userId,
      actorRole: context.memberRole,
      entityType: 'documents',
      pharmacyId: context.pharmacyId,
      ipAddress,
      summary: {
        docCategory: meta.docCategory,
        errorCode: err instanceof ApiError ? err.code : 'VALIDATION_ERROR',
      },
    });
    throw err;
  }

  const scanResult = await scanner.scanBuffer(
    fileParams.bytes,
    validated.detectedMime
  );
  if (scanResult.status === 'infected') {
    await recordAuditEvent({
      action: 'document.upload.malware_detected',
      actorUserId: context.userId,
      actorRole: context.memberRole,
      entityType: 'documents',
      pharmacyId: context.pharmacyId,
      ipAddress,
      strict: true,
      summary: { engine: scanResult.engine },
    });
    throw new ApiError(
      400,
      'INFECTED_FILE',
      'The uploaded file failed security scanning.'
    );
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  if (meta.replaceDocumentId) {
    const { data: oldDoc } = await supabase
      .from('documents')
      .select('id, pharmacy_id, is_deleted')
      .eq('id', meta.replaceDocumentId)
      .eq('pharmacy_id', context.pharmacyId)
      .maybeSingle();

    if (!oldDoc || oldDoc.is_deleted) {
      throw new ApiError(
        404,
        'REPLACE_TARGET_NOT_FOUND',
        'Document to replace was not found for this pharmacy.'
      );
    }
  }

  const objectPath = `${context.pharmacyId}/${randomUUID()}.${validated.canonicalExt}`;
  const { error: storageError } = await supabase.storage
    .from('private_docs')
    .upload(objectPath, fileParams.bytes, {
      contentType: validated.detectedMime,
      upsert: false,
    });

  if (storageError) {
    throw new ApiError(
      500,
      'STORAGE_UPLOAD_FAILED',
      'Unable to store uploaded document.'
    );
  }

  const { data: doc, error: dbError } = await supabase
    .from('documents')
    .insert({
      pharmacy_id: context.pharmacyId,
      bucket: 'private_docs',
      object_path: objectPath,
      doc_category: meta.docCategory,
      mime_type: validated.detectedMime,
      size_bytes: validated.sizeBytes,
      uploaded_by: context.userId,
      review_status: 'pending_review',
      scan_status: 'pending_scan',
      expires_on: meta.expiresOn ?? null,
    })
    .select('*')
    .single();

  if (dbError || !doc) {
    await admin.storage.from('private_docs').remove([objectPath]);
    throw new ApiError(
      500,
      'DOCUMENT_METADATA_FAILED',
      'Unable to record uploaded document metadata.'
    );
  }

  if (scanResult.status === 'clean') {
    await admin
      .from('documents')
      .update({ scan_status: 'clean' })
      .eq('id', doc.id);
    doc.scan_status = 'clean';
  }

  if (meta.replaceDocumentId) {
    await admin
      .from('documents')
      .update({ replaced_by_doc_id: doc.id })
      .eq('id', meta.replaceDocumentId)
      .eq('pharmacy_id', context.pharmacyId);

    await recordAuditEvent({
      action: 'document.replaced',
      actorUserId: context.userId,
      actorRole: context.memberRole,
      entityType: 'documents',
      entityId: doc.id,
      pharmacyId: context.pharmacyId,
      ipAddress,
      strict: true,
      summary: { replacedDocId: meta.replaceDocumentId },
    });
  }

  await recordAuditEvent({
    action: 'document.upload.completed',
    actorUserId: context.userId,
    actorRole: context.memberRole,
    entityType: 'documents',
    entityId: doc.id,
    pharmacyId: context.pharmacyId,
    ipAddress,
    strict: true,
    summary: {
      docCategory: doc.doc_category,
      mimeType: doc.mime_type,
      sizeBytes: doc.size_bytes,
      scanStatus: doc.scan_status,
    },
  });

  return { document: doc };
}

export async function listPharmacyDocuments(
  pharmacyId: string
): Promise<DocumentRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('pharmacy_id', pharmacyId)
    .eq('is_deleted', false)
    .order('created_at', { ascending: false });

  if (error) {
    throw new ApiError(
      500,
      'DOCUMENT_LIST_FAILED',
      'Unable to load pharmacy documents.'
    );
  }

  return data ?? [];
}

export async function createPrivateSignedUrl(params: {
  actorUserId: string;
  actorRole: string;
  documentId: string;
  expectedPharmacyId?: string;
  ipAddress: string;
}): Promise<{ signedUrl: string; expiresIn: number }> {
  const admin = createSupabaseAdminClient();
  const { data: doc } = await admin
    .from('documents')
    .select('id, pharmacy_id, bucket, object_path, is_deleted')
    .eq('id', params.documentId)
    .maybeSingle();

  if (!doc || doc.is_deleted) {
    throw new ApiError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
  }

  if (
    params.expectedPharmacyId &&
    doc.pharmacy_id !== params.expectedPharmacyId
  ) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'You do not have access to this document.'
    );
  }

  if (doc.bucket !== 'private_docs') {
    throw new ApiError(
      400,
      'NOT_PRIVATE_DOCUMENT',
      'Signed URLs are only issued for private documents.'
    );
  }

  const { data: signedData, error: signedError } = await admin.storage
    .from('private_docs')
    .createSignedUrl(doc.object_path, SIGNED_URL_EXPIRY_SECONDS);

  if (signedError || !signedData?.signedUrl) {
    throw new ApiError(
      500,
      'SIGNED_URL_FAILED',
      'Unable to generate temporary document link.'
    );
  }

  // Never log the signedUrl or token query string.
  await recordAuditEvent({
    action: 'document.signed_url.issued',
    actorUserId: params.actorUserId,
    actorRole: params.actorRole,
    entityType: 'documents',
    entityId: doc.id,
    pharmacyId: doc.pharmacy_id,
    ipAddress: params.ipAddress,
    strict: true,
    summary: { expiresInSeconds: SIGNED_URL_EXPIRY_SECONDS },
  });

  return {
    signedUrl: signedData.signedUrl,
    expiresIn: SIGNED_URL_EXPIRY_SECONDS,
  };
}

export async function listAdminDocuments(params: {
  reviewStatus?: Database['public']['Enums']['document_review_status'];
  page: number;
  pageSize: number;
}) {
  const supabase = await createSupabaseServerClient();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from('documents')
    .select('*, pharmacies ( display_name, slug )', { count: 'exact' })
    .eq('is_deleted', false)
    .eq('bucket', 'private_docs')
    .order('created_at', { ascending: false })
    .range(from, to);

  if (params.reviewStatus) {
    query = query.eq('review_status', params.reviewStatus);
  }

  const { data, count, error } = await query;
  if (error) {
    throw new ApiError(
      500,
      'ADMIN_DOCUMENT_LIST_FAILED',
      'Unable to load documents.'
    );
  }

  return { items: data ?? [], total: count ?? 0 };
}

export async function reviewPrivateDocument(
  adminContext: AuthenticatedContext,
  documentId: string,
  input: DocumentReviewInput,
  ipAddress: string
): Promise<{
  documentId: string;
  pharmacyId: string;
  reviewStatus: Database['public']['Enums']['document_review_status'];
}> {
  const admin = createSupabaseAdminClient();
  const { data: rpcData, error: rpcError } = await admin.rpc(
    'review_document_atomic',
    {
      p_document_id: documentId,
      p_admin_user_id: adminContext.userId,
      p_review_status: input.reviewStatus,
      p_review_note: input.reviewNote ?? '',
      p_ip_hash: hashClientIp(ipAddress) ?? '',
    }
  );

  if (rpcError || !rpcData || rpcData.length === 0) {
    const msg = rpcError?.message ?? '';
    if (msg.includes('DOCUMENT_NOT_FOUND')) {
      throw new ApiError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }
    if (msg.includes('SELF_APPROVAL_FORBIDDEN')) {
      throw new ApiError(
        403,
        'SELF_APPROVAL_FORBIDDEN',
        'You cannot review or approve your own pharmacy document.'
      );
    }
    if (msg.includes('ALREADY_REVIEWED')) {
      throw new ApiError(
        409,
        'ALREADY_REVIEWED',
        'This document has already been reviewed.'
      );
    }
    if (msg.includes('DOCUMENT_TERMINAL_STATUS')) {
      throw new ApiError(
        409,
        'DOCUMENT_TERMINAL_STATUS',
        'Expired or revoked documents cannot be re-approved.'
      );
    }
    throw new ApiError(
      500,
      'DOCUMENT_REVIEW_FAILED',
      'Unable to record document review decision.'
    );
  }

  const row = rpcData[0];
  if (!row) {
    throw new ApiError(
      500,
      'DOCUMENT_REVIEW_FAILED',
      'Unable to record document review decision.'
    );
  }

  return {
    documentId: row.document_id,
    pharmacyId: row.pharmacy_id,
    reviewStatus: row.new_review_status,
  };
}

export async function promoteStorefrontDocument(
  adminContext: AuthenticatedContext,
  sourceDocId: string,
  ipAddress: string
): Promise<{ publicDocId: string; pharmacyId: string }> {
  const admin = createSupabaseAdminClient();

  const { data: src } = await admin
    .from('documents')
    .select('*')
    .eq('id', sourceDocId)
    .eq('is_deleted', false)
    .maybeSingle();

  if (!src) {
    throw new ApiError(404, 'DOCUMENT_NOT_FOUND', 'Source document not found.');
  }

  if (
    src.bucket !== 'private_docs' ||
    src.doc_category !== 'storefront_image_pending'
  ) {
    throw new ApiError(
      403,
      'PRIVATE_DOCUMENT_PROMOTION_FORBIDDEN',
      'Private verification documents cannot be promoted to public storage.'
    );
  }

  if (src.review_status !== 'approved') {
    throw new ApiError(
      409,
      'DOCUMENT_NOT_APPROVED',
      'Document must be approved before promotion.'
    );
  }

  if (src.scan_status !== 'clean') {
    throw new ApiError(
      409,
      'SCAN_REQUIRED',
      'Unscanned files cannot be promoted to public storage.'
    );
  }

  const { data: downloaded, error: dlError } = await admin.storage
    .from('private_docs')
    .download(src.object_path);

  if (dlError || !downloaded) {
    throw new ApiError(
      500,
      'PROMOTION_DOWNLOAD_FAILED',
      'Unable to read source document for promotion.'
    );
  }

  const ext = src.mime_type === 'image/png' ? 'png' : 'jpg';
  const publicPath = `${src.pharmacy_id}/${randomUUID()}.${ext}`;
  const bytes = new Uint8Array(await downloaded.arrayBuffer());

  const { error: uploadErr } = await admin.storage
    .from('public_media')
    .upload(publicPath, bytes, {
      contentType: src.mime_type,
      upsert: false,
    });

  if (uploadErr) {
    throw new ApiError(
      500,
      'PROMOTION_UPLOAD_FAILED',
      'Unable to publish approved image to public media.'
    );
  }

  const { data: rpcData, error: rpcError } = await admin.rpc(
    'promote_storefront_document_atomic',
    {
      p_source_doc_id: src.id,
      p_admin_user_id: adminContext.userId,
      p_public_object_path: publicPath,
      p_mime_type: src.mime_type,
      p_size_bytes: src.size_bytes,
      p_ip_hash: hashClientIp(ipAddress) ?? '',
    }
  );

  if (rpcError || !rpcData || rpcData.length === 0) {
    // Compensating cleanup so public_media never holds orphaned blobs.
    await admin.storage.from('public_media').remove([publicPath]);
    throw new ApiError(
      500,
      'PROMOTION_RECORD_FAILED',
      'Unable to finalize public media promotion.'
    );
  }

  const row = rpcData[0];
  if (!row) {
    await admin.storage.from('public_media').remove([publicPath]);
    throw new ApiError(
      500,
      'PROMOTION_RECORD_FAILED',
      'Unable to finalize public media promotion.'
    );
  }

  return { publicDocId: row.public_doc_id, pharmacyId: row.pharmacy_id };
}

export interface RevocationDeps {
  beginRevoke: (params: {
    publicDocId: string;
    adminUserId: string;
    reason: string;
    ipHash: string;
  }) => Promise<{ pharmacyId: string; objectPath: string }>;
  removePublicObject: (objectPath: string) => Promise<void>;
  completeRevoke: (params: {
    publicDocId: string;
    adminUserId: string;
    reason: string;
    ipHash: string;
  }) => Promise<void>;
}

function createDefaultRevocationDeps(): RevocationDeps {
  const admin = createSupabaseAdminClient();
  return {
    async beginRevoke(params) {
      const { data, error } = await admin.rpc(
        'begin_revoke_promoted_document_atomic',
        {
          p_public_doc_id: params.publicDocId,
          p_admin_user_id: params.adminUserId,
          p_reason: params.reason,
          p_ip_hash: params.ipHash,
        }
      );
      if (error || !data || data.length === 0) {
        const msg = error?.message ?? '';
        if (msg.includes('DOCUMENT_NOT_FOUND')) {
          throw new ApiError(
            404,
            'DOCUMENT_NOT_FOUND',
            'Public document not found.'
          );
        }
        if (msg.includes('ALREADY_REVOKED')) {
          throw new ApiError(
            409,
            'ALREADY_REVOKED',
            'Document has already been revoked.'
          );
        }
        if (msg.includes('REVOCATION_REASON_REQUIRED')) {
          throw new ApiError(
            400,
            'VALIDATION_ERROR',
            'A revocation reason of at least 5 characters is required.'
          );
        }
        throw new ApiError(
          500,
          'REVOCATION_BEGIN_FAILED',
          'Unable to initiate document revocation.'
        );
      }
      const row = data[0];
      if (!row) {
        throw new ApiError(
          500,
          'REVOCATION_BEGIN_FAILED',
          'Unable to initiate document revocation.'
        );
      }
      return { pharmacyId: row.pharmacy_id, objectPath: row.object_path };
    },
    async removePublicObject(objectPath) {
      const { error } = await admin.storage
        .from('public_media')
        .remove([objectPath]);
      if (error) {
        throw new ApiError(
          502,
          'STORAGE_DELETE_FAILED',
          'Public profile reference was detached, but storage object removal failed. Retry revocation to complete cleanup.'
        );
      }
    },
    async completeRevoke(params) {
      const { data, error } = await admin.rpc(
        'complete_revoke_promoted_document_atomic',
        {
          p_public_doc_id: params.publicDocId,
          p_admin_user_id: params.adminUserId,
          p_reason: params.reason,
          p_ip_hash: params.ipHash,
        }
      );
      if (error || !data || data.length === 0) {
        const msg = error?.message ?? '';
        if (msg.includes('ALREADY_REVOKED')) {
          throw new ApiError(
            409,
            'ALREADY_REVOKED',
            'Document has already been revoked.'
          );
        }
        throw new ApiError(
          500,
          'REVOCATION_COMPLETE_FAILED',
          'Storage object removed, but revocation completion audit failed. Retry to finalize.'
        );
      }
    },
  };
}

/**
 * Two-phase retry-safe revocation for promoted `public_media` documents:
 * 1) PostgreSQL RPC atomically detaches `storefront_image_doc_id`, marks `review_status = 'revoked'`,
 *    and records `document.revocation.initiated` while keeping `storage_deleted_at = NULL`.
 * 2) Idempotently deletes the `public_media` object from Storage (throws 502 if deletion fails).
 * 3) PostgreSQL RPC atomically records `storage_deleted_at = now()` and `document.revoked` audit log.
 * Note: PostgreSQL and Supabase Storage are separate services; this two-phase protocol ensures
 * partial failures never falsely appear fully revoked and can always be safely retried.
 */
export async function revokePromotedDocument(
  adminContext: AuthenticatedContext,
  publicDocId: string,
  reason: string,
  ipAddress: string,
  deps: RevocationDeps = createDefaultRevocationDeps()
): Promise<void> {
  const ipHash = hashClientIp(ipAddress) ?? '';

  const { objectPath } = await deps.beginRevoke({
    publicDocId,
    adminUserId: adminContext.userId,
    reason,
    ipHash,
  });

  await deps.removePublicObject(objectPath);

  await deps.completeRevoke({
    publicDocId,
    adminUserId: adminContext.userId,
    reason,
    ipHash,
  });
}

const ALLOWED_PUBLIC_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export interface ControlledPublicDocument {
  stream: ReadableStream<Uint8Array>;
  mimeType: string;
  sizeBytes: number;
}

/**
 * Authoritative per-request eligibility check and private Storage stream retrieval
 * for revocable storefront media. Avoids full-file buffering, never caches, and
 * never leaks private paths.
 */
export async function loadControlledPublicDocument(
  documentId: string
): Promise<ControlledPublicDocument | null> {
  const admin = createSupabaseAdminClient();
  const { data: doc } = await admin
    .from('documents')
    .select(
      'id, pharmacy_id, bucket, object_path, doc_category, mime_type, review_status, scan_status, is_deleted, storage_deleted_at, expires_on'
    )
    .eq('id', documentId)
    .maybeSingle();

  if (
    !doc ||
    doc.is_deleted ||
    doc.storage_deleted_at !== null ||
    doc.bucket !== 'public_media' ||
    doc.doc_category !== 'storefront_image_approved' ||
    doc.review_status !== 'approved' ||
    doc.scan_status !== 'clean' ||
    !ALLOWED_PUBLIC_IMAGE_MIMES.has(doc.mime_type)
  ) {
    return null;
  }

  if (doc.expires_on) {
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (doc.expires_on < todayUtc) {
      return null;
    }
  }

  const { data: pharmacy } = await admin
    .from('pharmacies')
    .select('id, status, storefront_image_doc_id')
    .eq('id', doc.pharmacy_id)
    .maybeSingle();

  if (
    !pharmacy ||
    pharmacy.status !== 'approved_active' ||
    pharmacy.storefront_image_doc_id !== doc.id
  ) {
    return null;
  }

  const { data: blob, error: dlError } = await admin.storage
    .from('public_media')
    .download(doc.object_path);

  if (dlError || !blob) {
    return null;
  }

  return {
    stream: blob.stream(),
    mimeType: doc.mime_type,
    sizeBytes: blob.size,
  };
}
