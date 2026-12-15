// Talking to the FocusSmith browser extension from focussmith.com.
//
// The extension lists this site in its manifest (externally_connectable), so a
// page here can message it directly with chrome.runtime.sendMessage. That is how
// "one-click connect" hands the extension a key without any copy and paste.

import { authedFetch } from '@/lib/api';

// Chrome Web Store id, plus any extra ids (an Edge Add-ons listing or an
// unpacked dev build), comma separated in NEXT_PUBLIC_EXTENSION_IDS.
export const EXTENSION_IDS = [
  'elagffoakelhikiabnhpchmencfncidm',
  ...(process.env.NEXT_PUBLIC_EXTENSION_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
].filter((id, i, all) => all.indexOf(id) === i);

export interface ExtensionStatus {
  id: string;
  version: string;
  hasKey: boolean;
  keyRejected: boolean;
  keyPrefix: string;
  email: string;
}

interface ApiKeyInfo {
  id: number;
  prefix: string;
}

type ChromeRuntime = {
  sendMessage: (id: string, msg: unknown, cb: (res: unknown) => void) => void;
  lastError?: { message?: string };
};

function runtime(): ChromeRuntime | null {
  const w = window as unknown as { chrome?: { runtime?: ChromeRuntime } };
  return w.chrome?.runtime?.sendMessage ? w.chrome.runtime : null;
}

/** Desktop Chrome, Edge, Brave, Opera and other Chromium browsers. */
export function isSupportedBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return false;
  const brands = (navigator as unknown as { userAgentData?: { brands?: { brand: string }[] } })
    .userAgentData?.brands;
  if (brands?.some((b) => /Chromium|Google Chrome|Microsoft Edge/i.test(b.brand))) return true;
  return /Chrome\/|Chromium\/|Edg\//.test(ua) && !/Firefox|FxiOS/.test(ua);
}

/** A short name for the key list in Settings, e.g. "Chrome on Windows". */
export function deviceLabel(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : 'Chrome';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Mac OS X/.test(ua)
      ? 'Mac'
      : /CrOS/.test(ua)
        ? 'ChromeOS'
        : /Linux/.test(ua)
          ? 'Linux'
          : 'computer';
  return `${browser} on ${os}`;
}

function send<T>(id: string, message: unknown, timeoutMs = 4000): Promise<T | null> {
  const rt = runtime();
  if (!rt) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    try {
      rt.sendMessage(id, message, (response) => {
        clearTimeout(timer);
        // Not installed, turned off, or an older version that can't be reached.
        if (rt.lastError) resolve(null);
        else resolve((response as T) ?? null);
      });
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

/** The installed extension in this browser, or null if none can be reached. */
export async function findExtension(): Promise<ExtensionStatus | null> {
  for (const id of EXTENSION_IDS) {
    const res = await send<Omit<ExtensionStatus, 'id'> & { ok: boolean }>(id, { action: 'ping' }, 1500);
    if (res?.ok) {
      return {
        id,
        version: res.version || '',
        hasKey: Boolean(res.hasKey),
        keyRejected: Boolean(res.keyRejected),
        keyPrefix: res.keyPrefix || '',
        email: res.email || '',
      };
    }
  }
  return null;
}

export async function listKeys(): Promise<ApiKeyInfo[]> {
  const res = await authedFetch('/api/api-keys');
  if (!res.ok) throw new Error('keys');
  return res.json();
}

/** Linked to the signed-in account with a key the account still accepts. */
export function isLinkedToMe(ext: ExtensionStatus, keys: ApiKeyInfo[]): boolean {
  return ext.hasKey && !ext.keyRejected && keys.some((k) => k.prefix === ext.keyPrefix);
}

/**
 * Create a key for this browser and hand it to the extension. Afterwards the
 * key the extension used before is revoked if it belonged to this account, so
 * reconnecting never piles up old keys. Returns the account email it now shows.
 */
export async function connectExtension(ext: ExtensionStatus): Promise<string> {
  const keys = await listKeys();
  const previous = keys.find((k) => ext.hasKey && k.prefix === ext.keyPrefix);

  const created = await authedFetch('/api/api-keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: deviceLabel() }),
  });
  if (!created.ok) throw new Error("Couldn't create a connection for this browser. Please try again.");
  const { key, id: newId } = (await created.json()) as { key: string; id: number };

  const result = await send<{ ok: boolean; email?: string; error?: string }>(
    ext.id,
    { action: 'connect', apiKey: key },
    10000,
  );
  if (!result?.ok) {
    // Don't leave an unused key behind.
    await authedFetch(`/api/api-keys/${newId}`, { method: 'DELETE' }).catch(() => undefined);
    throw new Error(
      result?.error === 'invalid'
        ? 'The extension could not verify the connection. Please try again.'
        : "The extension didn't respond. Make sure it is turned on, then try again.",
    );
  }

  if (previous && previous.id !== newId) {
    await authedFetch(`/api/api-keys/${previous.id}`, { method: 'DELETE' }).catch(() => undefined);
  }
  return result.email || '';
}
