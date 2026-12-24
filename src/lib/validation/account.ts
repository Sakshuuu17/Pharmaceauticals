import { z } from 'zod';
import { phoneOptionalSchema } from '@/lib/validation/onboarding';

/**
 * Strict schema for authenticated user self-service profile updates.
 * Rejects unknown keys (`email`, `role`, `globalRoles`, `status`, `id`, `userId`, etc.)
 * to prevent mass assignment.
 */
export const updateAccountProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(120, 'Full name must not exceed 120 characters.')
      .optional(),
    phone: phoneOptionalSchema,
  })
  .strict()
  .refine((data) => data.fullName !== undefined || data.phone !== undefined, {
    message: 'At least one updatable field (fullName or phone) is required.',
  });

export type UpdateAccountProfileInput = z.infer<
  typeof updateAccountProfileSchema
>;
