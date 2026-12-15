import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { AUTHOR, formatDate, getPost, getPosts } from '@/lib/blog';
import { EXTENSION_CTA, EXTENSION_URL } from '@/lib/site';

export const dynamicParams = false;

export function generateStaticParams() {
  return getPosts().map((p) => ({ slug: p.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const post = getPost(params.slug);
  if (!post) return {};
  return {
    title: `${post.title} | FocusSmith`,
    description: post.description,
    alternates: { canonical: `/blog/${post.slug}` },
    authors: [{ name: AUTHOR }],
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.description,
      url: `/blog/${post.slug}`,
      publishedTime: post.date,
      modifiedTime: post.updated || post.date,
      authors: [AUTHOR],
    },
    twitter: { card: 'summary_large_image', title: post.title, description: post.description },
  };
}

export default function BlogPost({ params }: { params: { slug: string } }) {
  const post = getPost(params.slug);
  if (!post) notFound();

  // Structured data so Google can show the date and author.
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    datePublished: post.date,
    dateModified: post.updated || post.date,
    author: { '@type': 'Person', name: AUTHOR },
    publisher: { '@type': 'Organization', name: 'FocusSmith', url: 'https://focussmith.com' },
    mainEntityOfPage: `https://focussmith.com/blog/${post.slug}`,
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <Link href="/blog" className="text-sm text-muted-foreground hover:text-foreground">
          ← All posts
        </Link>
        <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">{post.title}</h1>
        <div className="mt-4 text-sm text-muted-foreground">
          By {AUTHOR} · {formatDate(post.date)}
          {post.updated && <> · Updated {formatDate(post.updated)}</>} · {post.readingMinutes} min read
          {post.draft && <span className="ml-2 rounded bg-destructive px-1.5 text-xs text-destructive-foreground">DRAFT</span>}
        </div>

        <article
          className="prose prose-invert mt-10 max-w-none prose-headings:font-semibold prose-a:text-primary prose-code:before:content-none prose-code:after:content-none"
          dangerouslySetInnerHTML={{ __html: post.html }}
        />

        <aside className="mt-16 rounded-lg border border-primary/30 bg-primary/5 p-6">
          <div className="text-lg font-semibold">Block distractions while you work</div>
          <p className="mt-2 text-muted-foreground">
            FocusSmith blocks the sites you choose during focus sessions, shows where your time went, and lets you ask an
            AI coach about your habits. Free forever.
          </p>
          <a
            href={EXTENSION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {EXTENSION_CTA}
          </a>
        </aside>
      </main>
      <SiteFooter />
    </div>
  );
}
