import type { Metadata } from 'next';
import Link from 'next/link';
import { getAuthenticatedUser } from '@/services/auth/session.service';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';

export const metadata: Metadata = {
  title: 'Set New Password — PharmaSite',
  description: 'Set a new password for your PharmaSite account.',
};

export const dynamic = 'force-dynamic';

export default async function ResetPasswordPage() {
  const user = await getAuthenticatedUser();

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Set a new password
        </h1>
        <p className="text-muted-foreground text-sm">
          Choose a strong password for your PharmaSite account.
        </p>
      </div>

      {user ? (
        <ResetPasswordForm />
      ) : (
        <div className="space-y-4 text-center">
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            Your password recovery session is missing or has expired. Please
            request a new recovery link.
          </div>
          <Link
            href="/forgot-password"
            className="text-primary inline-block text-sm font-medium hover:underline"
          >
            Request a new reset link
          </Link>
        </div>
      )}
    </div>
  );
}
