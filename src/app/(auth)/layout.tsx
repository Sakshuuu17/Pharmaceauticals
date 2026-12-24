import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="bg-secondary/40 flex min-h-screen flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Link
          href="/"
          className="text-foreground inline-flex w-full items-center justify-center gap-2 text-lg font-semibold tracking-tight"
        >
          <ShieldCheck className="text-primary h-5 w-5" aria-hidden="true" />
          <span>PharmaSite</span>
        </Link>
      </div>

      <main className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="border-border bg-background rounded-lg border px-6 py-8 shadow-sm sm:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
