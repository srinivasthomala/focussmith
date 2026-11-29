'use client';

import { useState } from 'react';
import { UpgradeButton } from '@/components/UpgradeButton';
import { FREE_FEATURES, PRO_FEATURES, PRO_PRICE, YEARLY_SAVING } from '@/lib/plans';

// Pro checkout shows "Coming soon" until payments are switched on.
const BILLING_ENABLED = process.env.NEXT_PUBLIC_BILLING_ENABLED === 'true';

function Check() {
  return (
    <svg viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 flex-none text-primary" aria-hidden="true">
      <path fill="currentColor" d="M8 13.6 4.4 10l-1.4 1.4L8 16.4l9-9L15.6 6z" />
    </svg>
  );
}

export function PricingCards({ signedIn }: { signedIn: boolean }) {
  const [interval, setPeriod] = useState<'month' | 'year'>('year');

  return (
    <div>
      <div className="mx-auto mb-10 flex w-fit rounded-full border border-border p-1 text-sm" role="group" aria-label="Billing period">
        {(['month', 'year'] as const).map((i) => (
          <button
            key={i}
            type="button"
            aria-pressed={interval === i}
            onClick={() => setPeriod(i)}
            className={`rounded-full px-5 py-2 font-medium transition-colors ${
              interval === i ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {i === 'month' ? 'Monthly' : `Yearly, save ${YEARLY_SAVING}`}
          </button>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-8">
          <h2 className="text-xl font-semibold">Free</h2>
          <p className="mt-4 text-4xl font-bold">$0</p>
          <p className="mt-1 text-sm text-muted-foreground">Free forever</p>
          <ul className="mt-8 space-y-3">
            {FREE_FEATURES.map((f) => (
              <li key={f} className="flex gap-3">
                <Check />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <a
            href={signedIn ? '/dashboard' : '/login?mode=signup'}
            className="mt-8 inline-flex h-11 w-full items-center justify-center rounded-md border border-border font-semibold hover:bg-secondary"
          >
            {signedIn ? 'Open your dashboard' : 'Create a free account'}
          </a>
        </div>

        <div className="relative rounded-xl border-2 border-primary bg-card p-8">
          <div className="absolute -top-3 left-8 rounded-full bg-primary px-3 py-0.5 text-xs font-semibold text-primary-foreground">
            Pro
          </div>
          <h2 className="text-xl font-semibold">FocusSmith Pro</h2>
          <p className="mt-4 text-4xl font-bold">
            {interval === 'year' ? PRO_PRICE.year : PRO_PRICE.month}
            <span className="text-base font-normal text-muted-foreground"> / {interval}</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {interval === 'year' ? 'About $3.33 a month, billed yearly' : 'Billed monthly, cancel any time'}
          </p>
          <ul className="mt-8 space-y-3">
            {PRO_FEATURES.map((f) => (
              <li key={f} className="flex gap-3">
                <Check />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          {BILLING_ENABLED ? (
            <UpgradeButton
              interval={interval}
              signedIn={signedIn}
              className="mt-8 inline-flex h-11 w-full items-center justify-center rounded-md bg-primary font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              Upgrade to Pro
            </UpgradeButton>
          ) : (
            <button
              type="button"
              disabled
              className="mt-8 inline-flex h-11 w-full cursor-not-allowed items-center justify-center rounded-md bg-primary/40 font-semibold text-primary-foreground"
            >
              Coming soon
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
