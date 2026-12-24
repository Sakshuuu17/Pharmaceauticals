import 'server-only';
import { z } from 'zod';
import { ApiError } from '@/lib/http/errors';
import { slugSchema } from '@/lib/validation/common';

const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  CLIENT_PHARMACY_SLUG: slugSchema.optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * Validates and returns server-only secrets.
 * Guarded by `server-only` so this module can never enter a client bundle.
 */
export function getServerEnv(): ServerEnv {
  const rawSlug = process.env.CLIENT_PHARMACY_SLUG?.trim();
  const parsed = serverEnvSchema.safeParse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    CLIENT_PHARMACY_SLUG: rawSlug ? rawSlug : undefined,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((issue) => issue.path.join('.'))
      .join(', ');
    throw new Error(
      `Invalid or missing server-only environment variables: ${missing}`
    );
  }

  return parsed.data;
}

/**
 * Server-only resolution of the single configured client pharmacy slug.
 * Fails closed with 503 STOREFRONT_NOT_CONFIGURED when missing, empty, or malformed.
 */
export function getClientPharmacySlug(): string {
  const raw = process.env.CLIENT_PHARMACY_SLUG?.trim() ?? '';
  const parsed = slugSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(
      503,
      'STOREFRONT_NOT_CONFIGURED',
      'Storefront configuration is unavailable.'
    );
  }
  return parsed.data;
}
