import { z } from 'zod';

/**
 * Shared input validation schemas reused across forms, Server Actions, and API routes.
 */

export const uuidSchema = z.string().uuid();

export const slugSchema = z
  .string()
  .min(3)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid slug format');

export const emailSchema = z.string().trim().email().max(254);

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export type PaginationInput = z.infer<typeof paginationSchema>;
