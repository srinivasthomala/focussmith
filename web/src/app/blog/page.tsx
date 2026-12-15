import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { formatDate, getPosts } from '@/lib/blog';

export const metadata: Metadata = {
  title: 'Blog | FocusSmith',
  description: 'Practical tips on focus, deep work and beating distractions, from the maker of FocusSmith.',
  alternates: { canonical: '/blog', types: { 'application/rss+xml': '/blog/rss.xml' } },
};

export default function BlogIndex() {
  const posts = getPosts();
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
        <h1 className="text-4xl font-bold tracking-tight">Blog</h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Practical tips on focus, deep work and beating distractions.
        </p>
        <div className="mt-12 space-y-10">
          {posts.length === 0 && <p className="text-muted-foreground">The first posts are on their way.</p>}
          {posts.map((p) => (
            <article key={p.slug} className="group">
              <Link href={`/blog/${p.slug}`} className="block">
                {p.image && (
                  <Image
                    src={p.image}
                    alt={p.imageAlt}
                    width={1200}
                    height={630}
                    className="mb-4 w-full rounded-xl border border-border transition-opacity group-hover:opacity-90"
                  />
                )}
                <div className="text-sm text-muted-foreground">
                  {formatDate(p.date)} · <strong className="font-semibold text-foreground">{p.readingMinutes} min read</strong>
                  {p.draft && <span className="ml-2 rounded bg-destructive px-1.5 text-xs text-destructive-foreground">DRAFT</span>}
                </div>
                <h2 className="mt-1 text-2xl font-semibold group-hover:text-primary">{p.title}</h2>
                <p className="mt-2 text-muted-foreground">{p.description}</p>
              </Link>
            </article>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
