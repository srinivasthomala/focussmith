// Public links used by the landing, privacy and terms pages.

// The Chrome Web Store listing (NEXT_PUBLIC_CHROME_STORE_URL can override it,
// e.g. an empty string falls back to the latest GitHub release).
export const CHROME_STORE_URL =
  process.env.NEXT_PUBLIC_CHROME_STORE_URL ?? 'https://chromewebstore.google.com/detail/focussmith/elagffoakelhikiabnhpchmencfncidm';
export const EXTENSION_URL =
  CHROME_STORE_URL || 'https://github.com/srinivasthomala/focussmith/releases/latest';
export const EXTENSION_CTA = CHROME_STORE_URL ? 'Add to Chrome, free' : 'Get the Chrome extension';

// Support address shown on the landing, privacy and terms pages.
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'focussmith.app@gmail.com';

export const GITHUB_URL = 'https://github.com/srinivasthomala/focussmith';
export const ISSUES_URL = `${GITHUB_URL}/issues`;
