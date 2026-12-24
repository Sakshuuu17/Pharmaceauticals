import { z } from 'zod';
import { uuidSchema } from '@/lib/validation/common';

export const ALLOWED_UPLOAD_CATEGORIES = [
  'licence_scan',
  'storefront_image_pending',
  'ownership_proof',
  'other',
] as const;

export const documentUploadMetaSchema = z.object({
  pharmacyId: uuidSchema,
  docCategory: z.enum(ALLOWED_UPLOAD_CATEGORIES),
  expiresOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.')
    .optional(),
  replaceDocumentId: uuidSchema.optional(),
});

export type DocumentUploadMetaInput = z.infer<typeof documentUploadMetaSchema>;

export const documentReviewSchema = z
  .object({
    reviewStatus: z.enum([
      'approved',
      'rejected',
      'replacement_required',
      'expired',
      'revoked',
    ]),
    reviewNote: z.string().trim().max(1000).optional().default(''),
  })
  .refine(
    (data) =>
      data.reviewStatus === 'approved' || data.reviewNote.trim().length >= 5,
    {
      message:
        'A review note of at least 5 characters is required for rejection, replacement, expiry, or revocation.',
      path: ['reviewNote'],
    }
  );

export type DocumentReviewInput = z.infer<typeof documentReviewSchema>;
