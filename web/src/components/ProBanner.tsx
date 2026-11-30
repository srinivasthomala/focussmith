'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BILLING_ENABLED } from '@/lib/plans';

const DISMISS_KEY = 'focussmith.proBannerDismissedAt';
const HIDE_FOR_MS = 7 * 24 * 60 * 60 * 1000; // comes back a week after closing

/** Slim Pro reminder on the dashboard for Free users. Closable for a week. */
export function ProBanner({ plan }: { plan: 'free' | 'pro' | null }) {
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    try {
      const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
      setHidden(Date.now() - at < HIDE_FOR_MS);
    } catch {
      setHidden(false);
    }
  }, []);

  if (!BILLING_ENABLED || plan !== 'free' || hidden) return null;

  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* stays closed for this visit only */
    }
  };

  return (
    <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
      <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">PRO</span>
      <p className="min-w-0 flex-1 text-sm">
        You&apos;re on Free: 5 Focus Coach questions and 1 AI summary a day.{' '}
        <span className="text-muted-foreground">
          Pro adds your full focus history, 30 questions and 10 summaries a day, from $3.33 a month.
        </span>
      </p>
      <div className="flex items-center gap-3">
        <Link
          href="/pricing"
          className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          See Pro
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Hide for a week"
          title="Hide for a week"
          className="text-lg leading-none text-muted-foreground hover:text-foreground"
        >
          ×
        </button>
      </div>
    </div>
  );
}
