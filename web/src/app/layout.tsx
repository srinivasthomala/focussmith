import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

const description =
  'FocusSmith blocks distracting sites during focus sessions of any length, tracks your focus time and gives you an AI coach. Free Chrome extension.';

export const metadata: Metadata = {
  metadataBase: new URL('https://focussmith.com'),
  title: 'FocusSmith: block distractions, focus longer',
  description,
  openGraph: {
    title: 'FocusSmith: block distractions, focus longer',
    description,
    url: '/',
    siteName: 'FocusSmith',
    images: [{ url: '/screenshots/dashboard-v3.png', width: 2850, height: 1799 }],
    type: 'website',
  },
  twitter: { card: 'summary_large_image' },
};

// Saved choice ('light' or 'dark' from the theme button), else the system's.
const THEME_SCRIPT = `try{var t=localStorage.getItem('theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.classList.toggle('dark',t==='dark')}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The theme class is set before paint by the script below, so the server
    // markup (no class) and the browser's can differ: hence suppressHydrationWarning.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className={inter.className}>{children}</body>
    </html>
  );
}


