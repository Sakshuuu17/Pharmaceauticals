'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = (await response.json()) as {
        ok?: boolean;
        message?: string;
        error?: { message?: string };
      };

      if (!response.ok || !data.ok) {
        setErrorMessage(
          data.error?.message ??
            'Unable to process your request. Please try again.'
        );
        return;
      }

      setSuccessMessage(
        data.message ??
          'If an account exists for that email address, a password reset link has been sent.'
      );
    } catch {
      setErrorMessage(
        'Network error while requesting reset. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          {errorMessage}
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900"
        >
          {successMessage}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor="forgot-email"
          className="text-foreground block text-sm font-medium"
        >
          Email address
        </label>
        <input
          id="forgot-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isSubmitting}
          className="border-border bg-background text-foreground focus:ring-ring block w-full rounded-md border px-3 py-2 text-sm focus:ring-2 focus:outline-none disabled:opacity-50"
          placeholder="you@example.com"
        />
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Sending reset link...' : 'Send reset link'}
      </Button>

      <p className="text-muted-foreground text-center text-sm">
        Remembered your password?{' '}
        <Link
          href="/login"
          className="text-primary font-medium hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
