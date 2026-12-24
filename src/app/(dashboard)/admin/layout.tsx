import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { requireGlobalRole } from '@/lib/auth/guards';
import { ApiError } from '@/lib/http/errors';
import { ForbiddenView } from '@/components/auth/forbidden-view';
import { SignOutButton } from '@/components/auth/sign-out-button';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let context;
  try {
    context = await requireGlobalRole('super_admin');
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      redirect('/login?next=/admin');
    }
    const msg =
      err instanceof ApiError
        ? err.message
        : 'Super Admin privileges are required to access this workspace.';
    return (
      <ForbiddenView title="Super Admin Access Required (403)" message={msg} />
    );
  }

  return (
    <div className="bg-secondary/30 min-h-screen">
      <header className="border-border bg-background border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/admin"
              className="text-foreground inline-flex items-center gap-2 text-base font-semibold tracking-tight"
            >
              <ShieldCheck
                className="text-primary h-5 w-5"
                aria-hidden="true"
              />
              <span>PharmaSite</span>
              <span className="border-border bg-secondary text-secondary-foreground rounded px-2 py-0.5 text-xs font-medium">
                Super Admin
              </span>
            </Link>

            <nav aria-label="Admin navigation" className="hidden gap-4 sm:flex">
              <Link
                href="/admin"
                className="text-foreground hover:text-primary text-sm font-medium"
              >
                Overview
              </Link>
              <Link
                href="/admin/applications"
                className="text-muted-foreground hover:text-primary text-sm font-medium"
              >
                Applications
              </Link>
              <Link
                href="/admin/documents"
                className="text-muted-foreground hover:text-primary text-sm font-medium"
              >
                Documents
              </Link>
              <Link
                href="/admin/users"
                className="text-muted-foreground hover:text-primary text-sm font-medium"
              >
                Users (Shell)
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

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
