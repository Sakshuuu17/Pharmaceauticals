import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRIVATE_DOC_MAX_BYTES,
  STOREFRONT_IMAGE_MAX_BYTES,
  validateUploadedDocumentBytes,
} from '../src/lib/security/file-validation.ts';
import { ApiError } from '../src/lib/http/errors.ts';
import { revokePromotedDocument } from '../src/services/pharmacy/document.service.ts';
import {
  documentReviewSchema,
  documentUploadMetaSchema,
} from '../src/lib/validation/documents.ts';

const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');
const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9,
]);
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

test('validateUploadedDocumentBytes accepts valid PDF, JPEG, and PNG', () => {
  const pdf = validateUploadedDocumentBytes({
    fileName: 'licence.pdf',
    declaredMime: 'application/pdf',
    docCategory: 'licence_scan',
    bytes: VALID_PDF,
  });
  assert.equal(pdf.detectedMime, 'application/pdf');
  assert.equal(pdf.canonicalExt, 'pdf');

  const jpg = validateUploadedDocumentBytes({
    fileName: 'storefront.jpg',
    declaredMime: 'image/jpeg',
    docCategory: 'storefront_image_pending',
    bytes: VALID_JPEG,
  });
  assert.equal(jpg.detectedMime, 'image/jpeg');

  const png = validateUploadedDocumentBytes({
    fileName: 'ownership.png',
    declaredMime: 'image/png',
    docCategory: 'ownership_proof',
    bytes: VALID_PNG,
  });
  assert.equal(png.detectedMime, 'image/png');
});

test('validateUploadedDocumentBytes rejects spoofed MIME, wrong extension, SVG, double extension, traversal, empty, and oversized files', () => {
  // Spoofed MIME
  assert.throws(
    () =>
      validateUploadedDocumentBytes({
        fileName: 'licence.pdf',
        declaredMime: 'image/png',
        docCategory: 'licence_scan',
        bytes: VALID_PDF,
      }),
    (e) => e?.code === 'MIME_SIGNATURE_MISMATCH'
  );

  // Extension mismatch (PNG bytes named .pdf)
  assert.throws(
    () =>
      validateUploadedDocumentBytes({
        fileName: 'fake.pdf',
        declaredMime: 'application/pdf',
        docCategory: 'licence_scan',
        bytes: VALID_PNG,
      }),
    (e) => e?.code === 'EXTENSION_SIGNATURE_MISMATCH'
  );

  // SVG payload disguised as .png
  assert.throws(
    () =>
      validateUploadedDocumentBytes({
        fileName: 'xss.png',
        declaredMime: 'image/png',
        docCategory: 'storefront_image_pending',
        bytes: Buffer.from('<svg onload="alert(1)"></svg>'),
      }),
    (e) => e?.code === 'INVALID_FILE_SIGNATURE'
  );

  // Double extension
  assert.throws(
    () =>
      validateUploadedDocumentBytes({
        fileName: 'payload.php.pdf',
        declaredMime: 'application/pdf',
        docCategory: 'licence_scan',
        bytes: VALID_PDF,
      }),
    (e) => e?.code === 'INVALID_FILENAME'
  );

  // Path traversal
  assert.throws(
    () =>
      validateUploadedDocumentBytes({
        fileName: '../../evil.pdf',
        declaredMime: 'application/pdf',
        docCategory: 'licence_scan',
        bytes: VALID_PDF,
      }),
    (e) => e?.code === 'INVALID_FILENAME'
  );

  // Empty file
  assert.throws(
    () =>
      validateUploadedDocumentBytes({
        fileName: 'empty.pdf',
        declaredMime: 'application/pdf',
        docCategory: 'licence_scan',
        bytes: new Uint8Array(0),
      }),
    (e) => e?.code === 'EMPTY_FILE'
  );

  // Oversized private doc (>5 MiB)
  const tooBig = new Uint8Array(PRIVATE_DOC_MAX_BYTES + 1);
  tooBig.set(VALID_PDF, 0);
  assert.throws(
    () =>
      validateUploadedDocumentBytes({
        fileName: 'huge.pdf',
        declaredMime: 'application/pdf',
        docCategory: 'licence_scan',
        bytes: tooBig,
      }),
    (e) => e?.code === 'FILE_TOO_LARGE'
  );

  // Oversized storefront image (>2 MiB)
  const tooBigImg = new Uint8Array(STOREFRONT_IMAGE_MAX_BYTES + 1);
  tooBigImg.set(VALID_PNG, 0);
  assert.throws(
    () =>
      validateUploadedDocumentBytes({
        fileName: 'banner.png',
        declaredMime: 'image/png',
        docCategory: 'storefront_image_pending',
        bytes: tooBigImg,
      }),
    (e) => e?.code === 'FILE_TOO_LARGE'
  );
});

test('document Zod schemas enforce allowed categories and mandatory rejection notes', () => {
  const disallowedCat = documentUploadMetaSchema.safeParse({
    pharmacyId: '11111111-1111-4111-8111-111111111111',
    docCategory: 'storefront_image_approved',
  });
  assert.equal(disallowedCat.success, false);

  const rejectNoNote = documentReviewSchema.safeParse({
    reviewStatus: 'rejected',
    reviewNote: 'no',
  });
  assert.equal(rejectNoNote.success, false);

  const validApprove = documentReviewSchema.safeParse({
    reviewStatus: 'approved',
  });
  assert.equal(validApprove.success, true);
});

test('revokePromotedDocument handles success, storage failure, retry, DB failure, and audit failure safely', async () => {
  const adminCtx = {
    userId: '11111111-1111-4111-8111-111111111111',
    email: 'admin@pharmasite.local',
    emailVerified: true,
    globalRoles: ['super_admin'],
  };

  // 1. Success sequence
  const calls = [];
  await revokePromotedDocument(
    adminCtx,
    '22222222-2222-4222-8222-222222222222',
    'Outdated image',
    '127.0.0.1',
    {
      async beginRevoke() {
        calls.push('begin');
        return {
          pharmacyId: '33333333-3333-4333-8333-333333333333',
          objectPath: 'p/img.png',
        };
      },
      async removePublicObject(path) {
        calls.push(`remove:${path}`);
      },
      async completeRevoke() {
        calls.push('complete');
      },
    }
  );
  assert.deepEqual(calls, ['begin', 'remove:p/img.png', 'complete']);

  // 2. Storage deletion failure does not call completeRevoke, then retry succeeds
  let attempt = 0;
  const retryCalls = [];
  const flakyDeps = {
    async beginRevoke() {
      retryCalls.push('begin');
      return {
        pharmacyId: '33333333-3333-4333-8333-333333333333',
        objectPath: 'p/img.png',
      };
    },
    async removePublicObject() {
      attempt += 1;
      retryCalls.push(`remove:${attempt}`);
      if (attempt === 1) {
        throw new ApiError(502, 'STORAGE_DELETE_FAILED', 'Storage unavailable');
      }
    },
    async completeRevoke() {
      retryCalls.push('complete');
    },
  };

  await assert.rejects(
    () =>
      revokePromotedDocument(
        adminCtx,
        '22222222-2222-4222-8222-222222222222',
        'Outdated image',
        '127.0.0.1',
        flakyDeps
      ),
    (e) => e?.code === 'STORAGE_DELETE_FAILED' && e?.status === 502
  );
  assert.deepEqual(retryCalls, ['begin', 'remove:1']);

  await revokePromotedDocument(
    adminCtx,
    '22222222-2222-4222-8222-222222222222',
    'Outdated image',
    '127.0.0.1',
    flakyDeps
  );
  assert.deepEqual(retryCalls, [
    'begin',
    'remove:1',
    'begin',
    'remove:2',
    'complete',
  ]);

  // 3. DB failure aborts before Storage removal
  let storageTouched = false;
  await assert.rejects(
    () =>
      revokePromotedDocument(
        adminCtx,
        '22222222-2222-4222-8222-222222222222',
        'Outdated image',
        '127.0.0.1',
        {
          async beginRevoke() {
            throw new ApiError(500, 'REVOCATION_BEGIN_FAILED', 'DB error');
          },
          async removePublicObject() {
            storageTouched = true;
          },
          async completeRevoke() {},
        }
      ),
    (e) => e?.code === 'REVOCATION_BEGIN_FAILED'
  );
  assert.equal(storageTouched, false);

  // 4. Audit/completion failure surfaces 500
  await assert.rejects(
    () =>
      revokePromotedDocument(
        adminCtx,
        '22222222-2222-4222-8222-222222222222',
        'Outdated image',
        '127.0.0.1',
        {
          async beginRevoke() {
            return {
              pharmacyId: '33333333-3333-4333-8333-333333333333',
              objectPath: 'p/img.png',
            };
          },
          async removePublicObject() {},
          async completeRevoke() {
            throw new ApiError(
              500,
              'REVOCATION_COMPLETE_FAILED',
              'Audit insert failed'
            );
          },
        }
      ),
    (e) => e?.code === 'REVOCATION_COMPLETE_FAILED'
  );
});
