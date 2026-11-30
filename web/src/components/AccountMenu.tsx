'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { authedFetch } from '@/lib/api';
import { BILLING_ENABLED } from '@/lib/plans';

interface Account {
  email: string;
  name: string | null;
  avatarUrl: string | null;
  provider: string | null;
}

/**
 * Avatar + name button with a dropdown (who you are, plan, Dashboard,
 * Settings, Upgrade, Sign out). Used on both the app pages and the public
 * pages, so a signed-in visitor sees the same account control everywhere.
 *
 * `onPlan` lets the parent show its own Upgrade button for Free users.
 */
export function AccountMenu({
  syncEmail = false,
  onPlan,
}: {
  syncEmail?: boolean;
  onPlan?: (plan: 'free' | 'pro') => void;
}) {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [plan, setPlan] = useState<'free' | 'pro' | null>(null);
  const [open, setOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data: { user } }) => {
        if (!user) return;
        const meta = user.user_metadata || {};
        setAccount({
          email: user.email || '',
          name: meta.full_name || meta.name || null,
          avatarUrl: meta.avatar_url || meta.picture || null,
          provider: user.app_metadata?.provider || null,
        });
        // Let the API record this account's email (from the verified token),
        // so the extension can show which account it's connected to.
        if (syncEmail) authedFetch('/api/me/sync', { method: 'POST' }).catch(() => {});
        authedFetch('/api/billing/plan')
          .then((r) => (r.ok ? r.json() : null))
          .then((p) => {
            if (!p) return;
            setPlan(p.plan);
            onPlan?.(p.plan);
          })
          .catch(() => {});
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close on an outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const signOut = async () => {
    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const label = account?.name || account?.email || 'Account';
  const initial = (label || '?').trim().charAt(0).toUpperCase();

  const avatar = (size: string) =>
    account?.avatarUrl && !avatarFailed ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={account.avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setAvatarFailed(true)}
        className={`${size} rounded-full object-cover`}
      />
    ) : (
      <span
        className={`${size} inline-flex items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground`}
      >
        {initial}
      </span>
    );

  const item = 'block w-full rounded-md px-2 py-2 text-left text-sm hover:bg-secondary';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={account ? `Signed in as ${account.email}` : 'Account'}
        className="flex h-9 items-center gap-2 rounded-full border border-border pl-1 pr-3 text-sm font-medium transition-colors hover:bg-secondary"
      >
        {avatar('h-7 w-7')}
        <span className="hidden max-w-[160px] truncate sm:inline">{label}</span>
        {plan === 'pro' && (
          <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold leading-4 text-primary-foreground">PRO</span>
        )}
        <svg viewBox="0 0 20 20" className="h-4 w-4 text-muted-foreground" aria-hidden="true">
          <path fill="currentColor" d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-72 rounded-lg border border-border bg-card p-2 text-sm shadow-xl shadow-black/40"
        >
          <div className="flex items-center gap-3 px-2 py-2">
            {avatar('h-10 w-10 shrink-0')}
            <div className="min-w-0">
              {account?.name && <div className="truncate font-semibold">{account.name}</div>}
              <div className="truncate text-muted-foreground">{account?.email}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {plan === 'pro' ? 'Pro plan' : plan === 'free' ? 'Free plan' : ''}
                {plan && account?.provider ? ' · ' : ''}
                {account?.provider ? `via ${account.provider === 'google' ? 'Google' : 'email'}` : ''}
              </div>
            </div>
          </div>
          <div className="my-1 border-t border-border" />
          <Link role="menuitem" href="/dashboard" className={item} onClick={() => setOpen(false)}>
            Dashboard
          </Link>
          <Link role="menuitem" href="/settings" className={item} onClick={() => setOpen(false)}>
            Settings
          </Link>
          {plan === 'free' && BILLING_ENABLED && (
            <Link
              role="menuitem"
              href="/pricing"
              className={`${item} font-semibold text-primary`}
              onClick={() => setOpen(false)}
            >
              Upgrade to Pro
            </Link>
          )}
          <div className="my-1 border-t border-border" />
          <button role="menuitem" onClick={signOut} className={item}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
