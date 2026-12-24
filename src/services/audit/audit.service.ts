import 'server-only';
import { createHash } from 'node:crypto';
import { ApiError } from '@/lib/http/errors';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { Json } from '@/types/database';

const SENSITIVE_KEY_PATTERN =
  /password|token|secret|authorization|cookie|key|credential/i;

function sanitizeSummary(
  input: Record<string, unknown> | undefined
): Record<string, Json | undefined> {
  if (!input) {
    return {};
  }

  const output: Record<string, Json | undefined> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      continue;
    }
    if (
      value === null ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      output[key] = value;
    }
  }
  return output;
}

export function hashClientIp(
  ipAddress: string | null | undefined
): string | null {
  if (!ipAddress) {
    return null;
  }
  return createHash('sha256').update(ipAddress.trim()).digest('hex');
}

export interface RecordAuditEventInput {
  action: string;
  actorUserId?: string | null;
  actorRole: string;
  entityType: string;
  entityId?: string | null;
  pharmacyId?: string | null;
  ipAddress?: string | null;
  summary?: Record<string, unknown>;
  strict?: boolean;
}

export interface RecordAuditEventResult {
  ok: boolean;
  errorCode?: string;
}

export interface AuditInsertClient {
  from: (table: 'audit_logs') => {
    insert: (row: {
      action: string;
      actor_user_id: string | null;
      actor_role: string;
      entity_type: string;
      entity_id: string | null;
      pharmacy_id: string | null;
      ip_hash: string | null;
      summary: Record<string, Json | undefined>;
    }) => PromiseLike<{ error: { code?: string; message: string } | null }>;
  };
}

/**
 * Records an immutable audit event into `public.audit_logs`.
 * Uses `createSupabaseAdminClient()` because `authenticated` and `anon`
 * have zero INSERT privileges on `audit_logs`.
 *
 * Inspects `{ error }` from Supabase so failed audit writes are never
 * silently treated as successful. When `strict: true`, throws `ApiError(500)`.
 */
export async function recordAuditEvent(
  input: RecordAuditEventInput,
  clientOverride?: AuditInsertClient
): Promise<RecordAuditEventResult> {
  try {
    const admin =
      clientOverride ??
      (createSupabaseAdminClient() as unknown as AuditInsertClient);

    const { error } = await admin.from('audit_logs').insert({
      action: input.action,
      actor_user_id: input.actorUserId ?? null,
      actor_role: input.actorRole,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      pharmacy_id: input.pharmacyId ?? null,
      ip_hash: hashClientIp(input.ipAddress),
      summary: sanitizeSummary(input.summary),
    });

    if (error) {
      console.error('[audit] Failed to record audit event', {
        action: input.action,
        code: error.code ?? 'UNKNOWN',
      });
      if (input.strict) {
        throw new ApiError(
          500,
          'AUDIT_LOG_FAILED',
          'Unable to complete request due to an audit logging error.'
        );
      }
      return { ok: false, errorCode: error.code ?? 'INSERT_FAILED' };
    }

    return { ok: true };
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    console.error('[audit] Unexpected audit logging failure', {
      action: input.action,
    });
    if (input.strict) {
      throw new ApiError(
        500,
        'AUDIT_LOG_FAILED',
        'Unable to complete request due to an audit logging error.'
      );
    }
    return { ok: false, errorCode: 'UNEXPECTED_ERROR' };
  }
}
