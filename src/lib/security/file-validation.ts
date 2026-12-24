import { ApiError } from '@/lib/http/errors';

export const PRIVATE_DOC_MAX_BYTES = 5_242_880; // 5 MiB
export const STOREFRONT_IMAGE_MAX_BYTES = 2_097_152; // 2 MiB

export type AllowedDocumentMime =
  'application/pdf' | 'image/jpeg' | 'image/png';

const CATEGORY_ALLOWED_MIMES: Record<string, AllowedDocumentMime[]> = {
  licence_scan: ['application/pdf', 'image/jpeg', 'image/png'],
  ownership_proof: ['application/pdf', 'image/jpeg', 'image/png'],
  other: ['application/pdf', 'image/jpeg', 'image/png'],
  storefront_image_pending: ['image/jpeg', 'image/png'],
};

const EXTENSION_TO_MIME: Record<string, AllowedDocumentMime> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

const MIME_TO_CANONICAL_EXT: Record<AllowedDocumentMime, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

/**
 * Detects file format strictly from magic bytes (file signature),
 * never trusting client-supplied MIME types or file extensions.
 */
export function detectMagicByteMime(
  bytes: Uint8Array
): AllowedDocumentMime | null {
  if (bytes.length < 8) {
    return null;
  }

  // Reject SVG/HTML/XML text payloads early
  const headAscii = Buffer.from(bytes.subarray(0, 64))
    .toString('utf8')
    .trimStart()
    .toLowerCase();
  if (
    headAscii.startsWith('<svg') ||
    headAscii.startsWith('<?xml') ||
    headAscii.startsWith('<!doctype') ||
    headAscii.startsWith('<html')
  ) {
    return null;
  }

  // PDF: %PDF-1.x or %PDF-2.x
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d &&
    (bytes[5] === 0x31 || bytes[5] === 0x32) &&
    bytes[6] === 0x2e
  ) {
    return 'application/pdf';
  }

  // JPEG: FF D8 FF ...
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  return null;
}

/**
 * Validates filename against traversal, null bytes, and suspicious double extensions.
 */
export function validateClientFilename(rawName: string): string {
  const name = rawName.trim();
  if (
    !name ||
    name.includes('..') ||
    name.includes('/') ||
    name.includes('\\') ||
    name.includes('\0')
  ) {
    throw new ApiError(400, 'INVALID_FILENAME', 'Invalid document filename.');
  }

  const parts = name.split('.');
  if (parts.length < 2) {
    throw new ApiError(
      400,
      'INVALID_FILENAME',
      'Document filename must include a valid extension.'
    );
  }

  // Reject dangerous double extensions such as `file.php.pdf` or `doc.exe.png`
  const dangerousInnerExts = new Set([
    'exe',
    'sh',
    'bat',
    'cmd',
    'ps1',
    'php',
    'js',
    'mjs',
    'html',
    'htm',
    'svg',
    'zip',
  ]);
  for (let i = 1; i < parts.length - 1; i += 1) {
    const seg = parts[i]?.toLowerCase() ?? '';
    if (dangerousInnerExts.has(seg)) {
      throw new ApiError(
        400,
        'INVALID_FILENAME',
        'Disallowed compound file extension.'
      );
    }
  }

  const ext = parts[parts.length - 1]?.toLowerCase() ?? '';
  if (!EXTENSION_TO_MIME[ext]) {
    throw new ApiError(
      400,
      'DISALLOWED_EXTENSION',
      'Only .pdf, .jpg, .jpeg, and .png files are permitted.'
    );
  }

  return ext;
}

export interface ValidatedUploadFile {
  detectedMime: AllowedDocumentMime;
  canonicalExt: string;
  sizeBytes: number;
}

export function validateUploadedDocumentBytes(params: {
  fileName: string;
  declaredMime: string;
  docCategory: string;
  bytes: Uint8Array;
}): ValidatedUploadFile {
  const ext = validateClientFilename(params.fileName);
  const extMime = EXTENSION_TO_MIME[ext];

  if (params.bytes.byteLength === 0) {
    throw new ApiError(400, 'EMPTY_FILE', 'Uploaded file cannot be empty.');
  }

  const maxBytes =
    params.docCategory === 'storefront_image_pending'
      ? STOREFRONT_IMAGE_MAX_BYTES
      : PRIVATE_DOC_MAX_BYTES;

  if (params.bytes.byteLength > maxBytes) {
    throw new ApiError(
      400,
      'FILE_TOO_LARGE',
      `File exceeds maximum allowed size (${Math.round(maxBytes / 1048576)} MB).`
    );
  }

  const detectedMime = detectMagicByteMime(params.bytes);
  if (!detectedMime) {
    throw new ApiError(
      400,
      'INVALID_FILE_SIGNATURE',
      'File signature does not match an approved PDF, JPEG, or PNG format.'
    );
  }

  if (detectedMime !== extMime) {
    throw new ApiError(
      400,
      'EXTENSION_SIGNATURE_MISMATCH',
      'File contents do not match the file extension.'
    );
  }

  if (
    params.declaredMime &&
    params.declaredMime !== 'application/octet-stream' &&
    params.declaredMime !== detectedMime
  ) {
    throw new ApiError(
      400,
      'MIME_SIGNATURE_MISMATCH',
      'Declared MIME type does not match actual file contents.'
    );
  }

  const allowedForCategory = CATEGORY_ALLOWED_MIMES[params.docCategory];
  if (!allowedForCategory || !allowedForCategory.includes(detectedMime)) {
    throw new ApiError(
      400,
      'DISALLOWED_CATEGORY_MIME',
      'This file type is not permitted for the selected document category.'
    );
  }

  return {
    detectedMime,
    canonicalExt: MIME_TO_CANONICAL_EXT[detectedMime],
    sizeBytes: params.bytes.byteLength,
  };
}
