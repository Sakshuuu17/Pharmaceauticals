import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { SignOutButton } from '@/components/auth/sign-out-button';

interface ForbiddenViewProps {
  title?: string;
  message?: string;
}

export function ForbiddenView({
  title = 'Access Forbidden (403)',
  message = 'You do not have permission to view this workspace.',
}: ForbiddenViewProps) {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      <div className="border-border bg-background w-full rounded-lg border p-8 shadow-sm">
        <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-700">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-foreground text-xl font-semibold tracking-tight">
          {title}
        </h1>
        <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
          {message}
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            href="/"
            className="border-border text-foreground hover:bg-secondary rounded-md border px-3.5 py-2 text-sm font-medium"
          >
            Return home
          </Link>
          <SignOutButton />
        </div>
      </div>
    </main>
  );
}
