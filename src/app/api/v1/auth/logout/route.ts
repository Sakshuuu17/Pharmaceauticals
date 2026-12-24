import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { handleApiError } from '@/lib/http/errors';
import { getTrustedClientIp } from '@/lib/security/client-ip';
import { recordAuditEvent } from '@/services/audit/audit.service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    await supabase.auth.signOut();

    if (user) {
      const ipAddress = getTrustedClientIp(request.headers);
      await recordAuditEvent({
        action: 'auth.logout',
        actorUserId: user.id,
        actorRole: 'authenticated',
        entityType: 'auth_session',
        entityId: user.id,
        ipAddress,
      });
    }

    return NextResponse.json(
      { ok: true, redirectTo: '/login' },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
