import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { requireAuthenticatedUser } from '@/lib/auth/guards';
import { ApiError } from '@/lib/http/errors';
import { getActivePharmacyMemberships } from '@/services/auth/session.service';
import { ForbiddenView } from '@/components/auth/forbidden-view';
import { SignOutButton } from '@/components/auth/sign-out-button';

export const dynamic = 'force-dynamic';

export default async function PharmacyLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let context;
  try {
    context = await requireAuthenticatedUser();
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      redirect('/login?next=/pharmacy');
    }
    const msg =
      err instanceof ApiError
        ? err.message
        : 'Your account cannot access this workspace.';
    return <ForbiddenView message={msg} />;
  }

  const memberships = await getActivePharmacyMemberships(context.userId);

  return (
    <div className="bg-secondary/30 min-h-screen">
      <header className="border-border bg-background border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/pharmacy"
              className="text-foreground inline-flex items-center gap-2 text-base font-semibold tracking-tight"
            >
              <ShieldCheck
                className="text-primary h-5 w-5"
                aria-hidden="true"
              />
              <span>PharmaSite</span>
              <span className="border-border bg-secondary text-secondary-foreground rounded px-2 py-0.5 text-xs font-medium">
                Pharmacy Workspace
              </span>
            </Link>

            <nav
              aria-label="Pharmacy navigation"
              className="hidden gap-4 sm:flex"
            >
              <Link
                href="/pharmacy"
                className="text-foreground hover:text-primary text-sm font-medium"
              >
                Overview
              </Link>
              <Link
                href="/pharmacy/settings"
                className="text-muted-foreground hover:text-primary text-sm font-medium"
              >
                Settings (Shell)
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right text-xs sm:block">
              <p className="text-foreground font-medium">{context.fullName}</p>
              <p className="text-muted-foreground">{context.email}</p>
            </div>
            <SignOutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {!context.emailVerified ? (
          <div
            role="alert"
            className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900"
          >
            <h1 className="font-semibold">Email Verification Required</h1>
            <p className="mt-1">
              Please verify your email address before accessing pharmacy
              management features.
            </p>
          </div>
        ) : memberships.length === 0 ? (
          <div className="border-border bg-background rounded-lg border p-8 text-center shadow-sm">
            <h1 className="text-foreground text-xl font-semibold">
              No Active Pharmacy Membership
            </h1>
            <p className="text-muted-foreground mx-auto mt-2 max-w-md text-sm">
              Your account is signed in, but you are not currently assigned to
              an active pharmacy. Pharmacy onboarding and invitation workflows
              will be enabled in Phase 2D.
            </p>
          </div>
        ) : (
          children
        )}
      </main>
    </div>
  );
}
