'use client';

import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { createClient } from '@/lib/supabase/client';

// Google's own sign-in button (Google Identity Services). Google checks the
// login on focussmith.com and hands back an ID token, which Supabase turns
// into a session. Unlike the redirect flow, the Google popup names
// focussmith.com instead of the Supabase project address.

export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';

interface GoogleId {
  initialize(config: {
    client_id: string;
    callback: (res: { credential: string }) => void;
    nonce: string;
    use_fedcm_for_button?: boolean;
    ux_mode?: 'popup';
  }): void;
  renderButton(el: HTMLElement, options: Record<string, unknown>): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

async function makeNonce(): Promise<[raw: string, hashed: string]> {
  const raw = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return [raw, hashed];
}

export default function GoogleSignIn({
  next,
  onError,
}: {
  next: string;
  onError: (message: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scriptReady, setScriptReady] = useState(false);
  // Read at sign-in time, so a change to these never redraws the button.
  const nextRef = useRef(next);
  const onErrorRef = useRef(onError);
  nextRef.current = next;
  onErrorRef.current = onError;

  // The script may already be on the page after client-side navigation.
  useEffect(() => {
    if (window.google?.accounts?.id) setScriptReady(true);
  }, []);

  useEffect(() => {
    if (!scriptReady || !box.current || !window.google) return;
    // Google draws its button a moment after renderButton, so clearing the
    // box can miss it. Each run gets its own child, removed on cleanup.
    const el = document.createElement('div');
    box.current.appendChild(el);
    const width = Math.min(400, Math.floor(box.current.getBoundingClientRect().width));
    let cancelled = false;

    makeNonce().then(([raw, hashed]) => {
      if (cancelled || !window.google) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        nonce: hashed,
        ux_mode: 'popup',
        use_fedcm_for_button: true,
        callback: async ({ credential }) => {
          const { error } = await createClient().auth.signInWithIdToken({
            provider: 'google',
            token: credential,
            nonce: raw,
          });
          if (error) {
            onErrorRef.current(error.message);
            return;
          }
          window.location.assign(nextRef.current);
        },
      });
      window.google.accounts.id.renderButton(el, {
        type: 'standard',
        theme: 'filled_black',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'center',
        // Google caps the width at 400px.
        width,
      });
    });

    return () => {
      cancelled = true;
      el.remove();
    };
  }, [scriptReady]);

  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onReady={() => setScriptReady(true)}
      />
      {/* Google's frame is a light page; on our dark color scheme the browser
          would paint it an opaque white box around the button. */}
      <div ref={box} className="flex min-h-[44px] w-full justify-center" style={{ colorScheme: 'light' }} />
    </>
  );
}
