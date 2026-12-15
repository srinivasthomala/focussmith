'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AccountMenu } from '@/components/AccountMenu';
import { ThemeToggle } from '@/components/ThemeToggle';
import { BILLING_ENABLED } from '@/lib/plans';

/** Top bar for the signed-in app pages (dashboard, settings). */
export function Nav() {
  const pathname = usePathname();
  const [plan, setPlan] = useState<'free' | 'pro' | null>(null);

  const linkClass = (href: string) =>
    `text-sm font-medium transition-colors ${
      pathname === href ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
    }`;

  return (
    <nav className="border-b border-border">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <Link href="/" className="text-xl font-bold text-primary">
            FocusSmith
          </Link>
          <div className="flex items-center gap-5">
            <Link href="/dashboard" className={linkClass('/dashboard')}>
              Dashboard
            </Link>
            <Link href="/settings" className={linkClass('/settings')}>
              Settings
            </Link>
            {plan === 'free' && BILLING_ENABLED && (
              <Link
                href="/pricing"
                className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Upgrade<span className="hidden sm:inline">&nbsp;to Pro</span>
              </Link>
            )}
            <ThemeToggle />
            <AccountMenu syncEmail onPlan={setPlan} />
          </div>
        </div>
      </div>
    </nav>
  );
}
