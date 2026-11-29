'use client';

import { useState } from 'react';
import { authedFetch } from '@/lib/api';

type Interval = 'month' | 'year';

/** Starts a hosted checkout and sends the browser to it. */
export async function startCheckout(interval: Interval): Promise<string | null> {
  const res = await authedFetch('/api/billing/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ interval }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) return body?.detail || 'Could not start checkout. Please try again.';
  window.location.assign(body.url);
  return null;
}

/** Opens the provider's page for changing card, plan or cancelling. */
export async function openBillingPortal(): Promise<string | null> {
  const res = await authedFetch('/api/billing/portal', { method: 'POST' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) return body?.detail || 'Could not open billing. Please try again.';
  window.location.assign(body.url);
  return null;
}

export function UpgradeButton({
  interval,
  signedIn,
  className,
  children,
}: {
  interval: Interval;
  signedIn: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!signedIn) {
    // Sign up first, then come back here to pay.
    return (
      <a href="/login?mode=signup&next=/pricing" className={className}>
        {children}
      </a>
    );
  }

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        className={className}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const err = await startCheckout(interval);
          if (err) {
            setError(err);
            setBusy(false);
          }
        }}
      >
        {busy ? 'Opening checkout...' : children}
      </button>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
    </div>
  );
}
