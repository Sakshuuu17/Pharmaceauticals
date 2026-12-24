import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getPublicEnv } from '@/lib/env';
import { getServerEnv } from '@/lib/env.server';
import type { Database } from '@/types/database';

/**
 * Privileged server-only Supabase admin client (bypasses RLS).
 * STRICTLY guarded by `server-only`. Use only in trusted server-side flows
 * after explicit authorization checks and audit logging (Phase 2C+).
 */
export function createSupabaseAdminClient() {
  const publicEnv = getPublicEnv();
  const serverEnv = getServerEnv();

  return createClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    serverEnv.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
