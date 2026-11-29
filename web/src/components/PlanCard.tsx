'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { openBillingPortal, startCheckout } from '@/components/UpgradeButton';
import { authedFetch } from '@/lib/api';
import { PRO_PRICE, type PlanInfo } from '@/lib/plans';

const BILLING_ENABLED = process.env.NEXT_PUBLIC_BILLING_ENABLED === 'true';

function formatDate(iso: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Plan, today's usage, and upgrade or manage-billing actions (Settings). */
export function PlanCard() {
  const [info, setInfo] = useState<PlanInfo | null>(null);
  const [justPaid, setJustPaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (): Promise<PlanInfo | null> => {
    try {
      const res = await authedFetch('/api/billing/plan');
      if (!res.ok) return null;
      const json: PlanInfo = await res.json();
      setInfo(json);
      return json;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    const paid = new URLSearchParams(window.location.search).get('billing') === 'success';
    setJustPaid(paid);
    load().then(async (first) => {
      if (!paid || first?.plan === 'pro') return;
      // The provider's webhook can land a few seconds after the redirect back.
      for (let i = 0; i < 10; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        if ((await load())?.plan === 'pro') return;
      }
    });
  }, []);

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    const err = await action();
    if (err) {
      setError(err);
      setBusy(false);
    }
  };

  if (!info) return null;
  const pro = info.plan === 'pro';
  const u = info.usage;

  return (
    <Card className={pro ? 'border-primary/60' : undefined}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Your plan
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              pro ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'
            }`}
          >
            {pro ? 'Pro' : 'Free'}
          </span>
        </CardTitle>
        <CardDescription>
          {pro
            ? info.cancelAtPeriodEnd
              ? `Cancelled. Pro stays on until ${formatDate(info.renewsAt)}.`
              : `Billed ${info.interval === 'year' ? 'yearly' : 'monthly'}${
                  info.renewsAt ? `, renews ${formatDate(info.renewsAt)}` : ''
                }.`
            : 'Upgrade for more Focus Coach questions and AI summaries.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {justPaid && !pro && (
          <p className="rounded-md border border-primary/30 bg-primary/10 p-3 text-sm">
            Thanks! Your payment went through. Pro switches on within a minute.
          </p>
        )}
        {justPaid && pro && (
          <p className="rounded-md border border-primary/30 bg-primary/10 p-3 text-sm">Welcome to FocusSmith Pro.</p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-border p-3">
            <div className="text-sm text-muted-foreground">Focus Coach today</div>
            <div className="mt-1 text-lg font-semibold">
              {u.coachRemainingToday} of {u.coachLimit} left
            </div>
            {u.coachMonthlyLimit && <div className="text-xs text-muted-foreground">Up to {u.coachMonthlyLimit} a month</div>}
          </div>
          <div className="rounded-md border border-border p-3">
            <div className="text-sm text-muted-foreground">AI summaries today</div>
            <div className="mt-1 text-lg font-semibold">
              {Math.min(u.summariesUsedToday, u.summaryLimit)} of {u.summaryLimit} used
            </div>
          </div>
        </div>

        {pro && info.canManage && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(openBillingPortal)}
            className="rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-60"
          >
            {busy ? 'Opening...' : 'Manage billing'}
          </button>
        )}

        {!pro && BILLING_ENABLED && info.checkoutEnabled && (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => startCheckout('year'))}
              className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
            >
              Upgrade, {PRO_PRICE.year} a year
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => startCheckout('month'))}
              className="rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-60"
            >
              {PRO_PRICE.month} a month
            </button>
          </div>
        )}
        {!pro && (
          <Link href="/pricing" className="block text-sm text-primary hover:underline">
            Compare plans
          </Link>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
      </CardContent>
    </Card>
  );
}
