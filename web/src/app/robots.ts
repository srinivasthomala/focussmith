import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // The API proxy has nothing to crawl. App and sign-in pages are not blocked
      // here on purpose: they send X-Robots-Tag: noindex (next.config.js), which
      // crawlers can only see if they are allowed to fetch the page.
      disallow: ['/api/'],
    },
    sitemap: 'https://focussmith.com/sitemap.xml',
    host: 'https://focussmith.com',
  };
}
