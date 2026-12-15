import type { MetadataRoute } from 'next';
import { getPosts } from '@/lib/blog';

const BASE = 'https://focussmith.com';

// Public pages only; the app pages need a sign-in and are kept out of search.
export default function sitemap(): MetadataRoute.Sitemap {
  const posts = getPosts().filter((p) => !p.draft);
  const blog: MetadataRoute.Sitemap = posts.length
    ? [
        { url: `${BASE}/blog`, changeFrequency: 'weekly', priority: 0.7 },
        ...posts.map((p) => ({
          url: `${BASE}/blog/${p.slug}`,
          lastModified: p.updated || p.date,
          changeFrequency: 'monthly' as const,
          priority: 0.6,
        })),
      ]
    : [];
  return [
    ...blog,
    { url: `${BASE}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${BASE}/pricing`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${BASE}/privacy`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE}/terms`, changeFrequency: 'yearly', priority: 0.3 },
  ];
}
