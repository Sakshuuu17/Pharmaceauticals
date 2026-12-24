import { z } from 'zod';
import { uuidSchema } from '@/lib/validation/common';
import {
  emailOptionalSchema,
  phoneOptionalSchema,
  pincodeSchema,
} from '@/lib/validation/onboarding';

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:MM format.');

export const dayHoursSchema = z.object({
  open: timeSchema,
  close: timeSchema,
  closed: z.boolean(),
});

export const operatingHoursSchema = z.object({
  monday: dayHoursSchema,
  tuesday: dayHoursSchema,
  wednesday: dayHoursSchema,
  thursday: dayHoursSchema,
  friday: dayHoursSchema,
  saturday: dayHoursSchema,
  sunday: dayHoursSchema,
});

export type OperatingHoursInput = z.infer<typeof operatingHoursSchema>;

/**
 * Non-legal profile update schema (editable by `owner` and `admin`).
 * Legal identity fields (`legalName`, `addressLine`, `district`, `city`, `pincode`)
 * and `status` are deliberately excluded.
 */
export const updateProfileSchema = z.object({
  pharmacyId: uuidSchema,
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(200, 'Display name must not exceed 200 characters.'),
  publicPhone: phoneOptionalSchema,
  publicEmail: emailOptionalSchema,
  description: z
    .string()
    .trim()
    .max(1000, 'Description must not exceed 1000 characters.')
    .optional()
    .or(z.literal('')),
  operatingHours: operatingHoursSchema.optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/**
 * Post-approval legal identity change request (`owner` only -> triggers `re_verification_required`).
 */
export const reverificationRequestSchema = z.object({
  pharmacyId: uuidSchema,
  legalName: z
    .string()
    .trim()
    .min(2, 'Legal pharmacy name must be at least 2 characters.')
    .max(200),
  addressLine: z.string().trim().min(5).max(300),
  district: z.string().trim().min(2).max(100),
  city: z.string().trim().min(2).max(100),
  pincode: pincodeSchema,
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide a reason for the legal identity change.')
    .max(500),
});

export type ReverificationRequestInput = z.infer<
  typeof reverificationRequestSchema
>;

export interface ProfileCompletionSummary {
  percentage: number;
  completedFields: string[];
  missingFields: string[];
}

export function computeProfileCompletion(pharmacy: {
  display_name: string;
  address_line: string;
  public_phone: string | null;
  public_email: string | null;
  description: string | null;
  operating_hours: unknown;
}): ProfileCompletionSummary {
  const checks: Array<{ label: string; done: boolean }> = [
    { label: 'Display Name', done: Boolean(pharmacy.display_name?.trim()) },
    { label: 'Premises Address', done: Boolean(pharmacy.address_line?.trim()) },
    {
      label: 'Public Contact (Phone or Email)',
      done: Boolean(
        pharmacy.public_phone?.trim() || pharmacy.public_email?.trim()
      ),
    },
    {
      label: 'Business Hours',
      done:
        typeof pharmacy.operating_hours === 'object' &&
        pharmacy.operating_hours !== null &&
        Object.keys(pharmacy.operating_hours).length > 0,
    },
    {
      label: 'Pharmacy Description',
      done: Boolean(pharmacy.description?.trim()),
    },
  ];

  const completedFields = checks.filter((c) => c.done).map((c) => c.label);
  const missingFields = checks.filter((c) => !c.done).map((c) => c.label);
  const percentage = Math.round((completedFields.length / checks.length) * 100);

  return { percentage, completedFields, missingFields };
}
