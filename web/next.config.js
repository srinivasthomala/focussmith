/** @type {import('next').NextConfig} */
// The browser calls /api/* on the web origin; Next proxies it to the FastAPI
// backend server-side. API_URL is a server-only env var (no NEXT_PUBLIC_ needed
// — the API origin is never exposed to the client). Defaults to local dev.
const API_URL = process.env.API_URL || 'http://localhost:8000';

const nextConfig = {
  experimental: {
    // Blog posts are read from web/content/blog at request time too (the
    // header's Blog link), so ship them with every server function.
    outputFileTracingIncludes: { '/**/*': ['./content/blog/**/*'] },
  },
  // Signed-in and sign-in pages stay out of Google. robots.txt lets crawlers
  // reach them so they can see this header and drop any old listing.
  async headers() {
    const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
    return ['/login', '/dashboard/:path*', '/settings/:path*', '/connect', '/auth/:path*'].map((source) => ({
      source,
      headers: noindex,
    }));
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${API_URL}/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;


