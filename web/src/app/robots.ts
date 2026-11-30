import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Signed-in app pages, the sign-in flow and the API proxy have nothing to index.
      disallow: ['/dashboard', '/settings', '/login', '/auth/', '/api/'],
    },
    sitemap: 'https://focussmith.com/sitemap.xml',
    host: 'https://focussmith.com',
  };
}
