'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AccountMenu } from '@/components/AccountMenu';
import { ThemeToggle } from '@/components/ThemeToggle';
import { EXTENSION_CTA, EXTENSION_URL } from '@/lib/site';

const LINKS = [
  { href: '/#features', label: 'Features', className: 'hidden sm:inline' },
  { href: '/#how', label: 'How it works', className: 'hidden md:inline' },
  { href: '/#pricing', label: 'Pricing', className: '' },
  { href: '/#faq', label: 'FAQ', className: 'hidden md:inline' },
];

/** Links and account area of the public header (landing, pricing, legal). */
export function SiteNav({ signedIn, showBlog = false }: { signedIn: boolean; showBlog?: boolean }) {
  const pathname = usePathname();
  const links = showBlog
    ? [...LINKS, { href: '/blog', label: 'Blog', className: 'hidden sm:inline' }]
    : LINKS;

  return (
    <nav className="flex items-center gap-5 text-sm font-medium">
      {links.map((l) => {
        // Only real pages get highlighted; the # links are sections of "/".
        const active = !l.href.includes('#') && (pathname === l.href || pathname.startsWith(`${l.href}/`));
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? 'page' : undefined}
            className={`${l.className} transition-colors ${
              active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {l.label}
          </Link>
        );
      })}
      <ThemeToggle />
      {!signedIn && (
        <Link href="/login" className="text-muted-foreground transition-colors hover:text-foreground">
          Sign in
        </Link>
      )}
      <a
        href={EXTENSION_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="hidden h-9 items-center rounded-md bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90 lg:inline-flex"
      >
        {EXTENSION_CTA}
      </a>
      {signedIn && <AccountMenu />}
    </nav>
  );
}
