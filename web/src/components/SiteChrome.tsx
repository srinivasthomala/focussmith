import Link from 'next/link';
import { SiteNav } from '@/components/SiteNav';
import { CONTACT_EMAIL, GITHUB_URL } from '@/lib/site';
import { isSignedIn } from '@/lib/supabase/user';
import { getPosts } from '@/lib/blog';

// The Blog link appears once there is a post to read.
const hasBlog = () => getPosts().length > 0;

// Header and footer for the public pages (landing, privacy, terms).

export async function SiteHeader() {
  const signedIn = await isSignedIn();
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="text-xl font-bold text-primary">
          FocusSmith
        </Link>
        <SiteNav signedIn={signedIn} showBlog={hasBlog()} />
      </div>
    </header>
  );
}

export async function SiteFooter() {
  const signedIn = await isSignedIn();
  return (
    <footer className="border-t border-border/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <span className="font-semibold text-foreground">FocusSmith</span> · Built by Srinivas Thomala
        </div>
        <div className="flex flex-wrap gap-5">
          <Link href="/pricing" className="hover:text-foreground">Pricing</Link>
          {hasBlog() && <Link href="/blog" className="hover:text-foreground">Blog</Link>}
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms</Link>
          <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-foreground">
            Contact
          </a>
          <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className="hover:text-foreground">
            GitHub
          </a>
          <Link href={signedIn ? '/dashboard' : '/login'} className="hover:text-foreground">
            {signedIn ? 'Dashboard' : 'Sign in'}
          </Link>
        </div>
      </div>
    </footer>
  );
}
