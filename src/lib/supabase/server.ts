import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { getPublicEnv } from '@/lib/env';
import type { Database } from '@/types/database';

/**
 * Server-side Supabase client for Server Components, Server Actions, and Route Handlers.
 * Propagates the authenticated user's session via HTTP-only cookies so RLS applies.
 */
export async function createSupabaseServerClient() {
  const env = getPublicEnv();
  const cookieStore = await cookies();

  const isHttps = env.NEXT_PUBLIC_SITE_URL.startsWith('https://');

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, {
                ...options,
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                secure: isHttps,
              })
            );
          } catch {
            // Safe to ignore when called from a Server Component render.
            // Session refresh will be wired in middleware during Phase 2C.
          }
        },
      },
    }
  );
}
