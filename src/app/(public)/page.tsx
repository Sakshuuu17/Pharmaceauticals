import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-6 py-16 text-center">
      <div className="border-border bg-secondary text-secondary-foreground mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium">
        <ShieldCheck className="text-primary h-3.5 w-3.5" aria-hidden="true" />
        <span>Phase 2A — Project Foundation Ready</span>
      </div>

      <h1 className="text-foreground text-4xl font-bold tracking-tight sm:text-5xl">
        PharmaSite
      </h1>

      <p className="text-muted-foreground mt-4 max-w-xl text-base leading-relaxed">
        Pharmacy public-information, discovery, and management platform
        foundation for Uttar Pradesh, prepared by VinayakAI. Business features,
        authentication, and dashboards will be implemented in subsequent
        approved phases.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link href="/api/health" className={cn(buttonVariants())}>
          Check Health Endpoint
        </Link>
        <a
          href="https://github.com/Sakshuuu17/Pharmaceauticals"
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: 'outline' }))}
        >
          Official Repository
        </a>
      </div>

      <p className="text-muted-foreground mt-10 text-xs">
        Informational platform foundation only — not an e-pharmacy. No real
        pharmacy, licence, or stock data is loaded in this phase.
      </p>
    </main>
  );
}
