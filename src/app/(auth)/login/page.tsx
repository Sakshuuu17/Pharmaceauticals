import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/login-form';
import { sanitizeRedirectPath } from '@/lib/security/redirect';

export const metadata: Metadata = {
  title: 'Sign in — PharmaSite',
  description: 'Sign in to your PharmaSite pharmacy or reviewer account.',
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const safeNext = params.next
    ? sanitizeRedirectPath(params.next, '/pharmacy')
    : undefined;
  const hasCallbackError = params.error === 'auth_callback_failed';

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Sign in to PharmaSite
        </h1>
        <p className="text-muted-foreground text-sm">
          Access your pharmacy management or platform review workspace.
        </p>
      </div>

      <LoginForm nextPath={safeNext} callbackError={hasCallbackError} />
    </div>
  );
}
