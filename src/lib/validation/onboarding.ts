import { z } from 'zod';
import { emailSchema, slugSchema, uuidSchema } from '@/lib/validation/common';

export const pincodeSchema = z
  .string()
  .trim()
  .regex(
    /^[1-9][0-9]{5}$/,
    'PIN code must be a valid 6-digit Indian PIN code.'
  );

export const phoneOptionalSchema = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s]{7,15}$/, 'Enter a valid contact phone number.')
  .optional()
  .or(z.literal(''));

export const emailOptionalSchema = emailSchema.optional().or(z.literal(''));

export const createDraftSchema = z.object({
  legalName: z
    .string()
    .trim()
    .min(2, 'Legal pharmacy name must be at least 2 characters.')
    .max(200, 'Legal pharmacy name must not exceed 200 characters.'),
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(200, 'Display name must not exceed 200 characters.'),
  slug: slugSchema,
  pharmacyType: z.enum(['retail', 'hospital']),
  addressLine: z
    .string()
    .trim()
    .min(5, 'Address line must be at least 5 characters.')
    .max(300, 'Address line must not exceed 300 characters.'),
  district: z
    .string()
    .trim()
    .min(2, 'District is required.')
    .max(100, 'District must not exceed 100 characters.'),
  city: z
    .string()
    .trim()
    .min(2, 'City is required.')
    .max(100, 'City must not exceed 100 characters.'),
  pincode: pincodeSchema,
  publicPhone: phoneOptionalSchema,
  publicEmail: emailOptionalSchema,
});

export type CreateDraftInput = z.infer<typeof createDraftSchema>;

export const updateDraftSchema = createDraftSchema.extend({
  pharmacyId: uuidSchema,
});

export type UpdateDraftInput = z.infer<typeof updateDraftSchema>;

export const submitApplicationSchema = z.object({
  pharmacyId: uuidSchema,
  attestationAccepted: z.literal(true, {
    message:
      'You must confirm that the submitted pharmacy details are accurate.',
  }),
  applicantNote: z.string().trim().max(500).optional(),
});

export type SubmitApplicationInput = z.infer<typeof submitApplicationSchema>;

export const adminDecisionSchema = z
  .object({
    decision: z.enum(['approved_active', 'needs_correction', 'rejected']),
    decisionNote: z
      .string()
      .trim()
      .max(1000, 'Decision note must not exceed 1000 characters.')
      .optional()
      .default(''),
  })
  .refine(
    (data) =>
      data.decision === 'approved_active' || data.decisionNote.length >= 5,
    {
      message:
        'A decision note of at least 5 characters is required when requesting corrections or rejecting.',
      path: ['decisionNote'],
    }
  );

export type AdminDecisionInput = z.infer<typeof adminDecisionSchema>;
