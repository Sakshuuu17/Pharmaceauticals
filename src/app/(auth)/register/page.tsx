import type { Metadata } from 'next';
import { RegisterForm } from '@/components/auth/register-form';

export const metadata: Metadata = {
  title: 'Create Account — PharmaSite',
  description: 'Register a PharmaSite account to begin pharmacy onboarding.',
};

export default function RegisterPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5 text-center">
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">
          Create your PharmaSite account
        </h1>
        <p className="text-muted-foreground text-sm">
          Account creation does not grant pharmacy approval or platform admin
          privileges.
        </p>
      </div>

      <RegisterForm />
    </div>
  );
}
