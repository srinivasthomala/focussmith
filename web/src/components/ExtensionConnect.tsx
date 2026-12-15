'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  connectExtension,
  findExtension,
  isLinkedToMe,
  isSupportedBrowser,
  listKeys,
  type ExtensionStatus,
} from '@/lib/extension';
import { EXTENSION_CTA, EXTENSION_URL } from '@/lib/site';

type State =
  | { kind: 'checking' }
  | { kind: 'unsupported' }
  | { kind: 'missing' }
  | { kind: 'ready'; ext: ExtensionStatus } // installed, not linked to anyone
  | { kind: 'rejected'; ext: ExtensionStatus } // its key was revoked or the account deleted
  | { kind: 'other'; ext: ExtensionStatus } // linked to a different account
  | { kind: 'connecting' }
  | { kind: 'linked'; email: string }
  | { kind: 'error'; message: string; ext: ExtensionStatus | null };

type Variant = 'page' | 'card' | 'banner';

/**
 * Finds the FocusSmith extension in this browser and links it to the signed-in
 * account with one click (or by itself, with `auto`). Covers: browsers that
 * can't run it, not installed or turned off, never connected, a revoked key,
 * linked to another account, and already linked.
 */
export function ExtensionConnect({
  variant,
  auto = false,
  hasKeys = null,
  onLinked,
}: {
  variant: Variant;
  auto?: boolean;
  /** Banner only: whether the account has any connected device at all. */
  hasKeys?: boolean | null;
  onLinked?: () => void;
}) {
  const [state, setState] = useState<State>({ kind: 'checking' });
  const busy = useRef(false);
  const autoTried = useRef(false);
  // Kept in a ref so a new callback each render doesn't restart detection.
  const linkedCallback = useRef(onLinked);
  linkedCallback.current = onLinked;

  const connect = useCallback(
    async (ext: ExtensionStatus) => {
      if (busy.current) return;
      busy.current = true;
      setState({ kind: 'connecting' });
      try {
        // Another tab may have just connected it: look again before creating a key.
        const fresh = (await findExtension()) ?? ext;
        if (isLinkedToMe(fresh, await listKeys())) {
          setState({ kind: 'linked', email: fresh.email });
        } else {
          const email = await connectExtension(fresh);
          setState({ kind: 'linked', email });
        }
        linkedCallback.current?.();
      } catch (err) {
        setState({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Something went wrong. Please try again.',
          ext,
        });
      } finally {
        busy.current = false;
      }
    },
    [],
  );

  const detect = useCallback(async () => {
    if (busy.current) return;
    if (!isSupportedBrowser()) {
      setState({ kind: 'unsupported' });
      return;
    }
    const ext = await findExtension();
    if (!ext) {
      setState((s) => (s.kind === 'linked' ? s : { kind: 'missing' }));
      return;
    }
    let keys;
    try {
      keys = await listKeys();
    } catch {
      setState({ kind: 'error', message: "Couldn't reach FocusSmith. Check your connection and try again.", ext });
      return;
    }
    if (isLinkedToMe(ext, keys)) {
      setState({ kind: 'linked', email: ext.email });
      return;
    }
    const next: State = !ext.hasKey
      ? { kind: 'ready', ext }
      : ext.keyRejected
        ? { kind: 'rejected', ext }
        : { kind: 'other', ext };
    // Never switch accounts without asking; otherwise connect straight away.
    if (auto && !autoTried.current && next.kind !== 'other') {
      autoTried.current = true;
      void connect(ext);
      return;
    }
    setState(next);
  }, [auto, connect]);

  // Check now, again whenever the tab regains focus (they may have just
  // installed or turned it on), and every few seconds while it is missing.
  useEffect(() => {
    void detect();
    const onFocus = () => void detect();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [detect]);

  useEffect(() => {
    if (state.kind !== 'missing') return;
    const timer = setInterval(() => void detect(), 3000);
    return () => clearInterval(timer);
  }, [state.kind, detect]);

  // The dashboard banner stays out of the way unless there is something to do.
  if (variant === 'banner') {
    if (state.kind === 'checking' || state.kind === 'linked') return null;
    if ((state.kind === 'missing' || state.kind === 'unsupported') && hasKeys !== false) return null;
  }

  const body = <Body state={state} variant={variant} onConnect={connect} onRetry={detect} />;

  if (variant === 'banner') {
    return <div className="mb-8 rounded-lg border border-primary/30 bg-primary/5 p-4">{body}</div>;
  }
  return body;
}

function Body({
  state,
  variant,
  onConnect,
  onRetry,
}: {
  state: State;
  variant: Variant;
  onConnect: (ext: ExtensionStatus) => void;
  onRetry: () => void;
}) {
  const big = variant === 'page';
  const title = (text: string) => (
    <div className={big ? 'text-xl font-semibold' : 'font-medium'}>{text}</div>
  );
  const text = (children: React.ReactNode) => (
    <p className="mt-1 text-sm text-muted-foreground">{children}</p>
  );
  const button = (label: string, onClick: () => void) => (
    <button
      onClick={onClick}
      className="mt-3 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
    >
      {label}
    </button>
  );
  const installLink = (
    <a
      href={EXTENSION_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-3 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
    >
      {EXTENSION_CTA}
    </a>
  );

  switch (state.kind) {
    case 'checking':
      return <>{title('Looking for the FocusSmith extension…')}</>;
    case 'connecting':
      return <>{title('Connecting the extension…')}{text('This takes a second.')}</>;
    case 'unsupported':
      return (
        <>
          {title('Open FocusSmith on a computer in Chrome')}
          {text(
            'The extension runs in Chrome, Edge, Brave and other Chromium browsers on Windows, Mac, Linux and ChromeOS. Open focussmith.com/connect there to link it.',
          )}
        </>
      );
    case 'missing':
      return (
        <>
          {title('Add the FocusSmith extension')}
          {text(
            <>
              Install it from the Chrome Web Store. It connects to your account by itself, nothing to copy.
              Already installed? Make sure it is turned on in <code className="text-xs">chrome://extensions</code>{' '}
              and updated, then come back to this tab.
            </>,
          )}
          {installLink}
        </>
      );
    case 'ready':
      return (
        <>
          {title('Connect the extension to your account')}
          {text('Your blocked sites and focus sessions will sync with this dashboard.')}
          {button('Connect in one click', () => onConnect(state.ext))}
        </>
      );
    case 'rejected':
      return (
        <>
          {title('The extension was disconnected')}
          {text('Its connection was removed or has expired. Reconnect to keep syncing.')}
          {button('Reconnect in one click', () => onConnect(state.ext))}
        </>
      );
    case 'other':
      return (
        <>
          {title('The extension is linked to a different account')}
          {text(
            <>
              It is connected to {state.ext.email ? <strong>{state.ext.email}</strong> : 'another FocusSmith account'}.
              Switch it to the account you are signed in with here?
            </>,
          )}
          {button('Switch to this account', () => onConnect(state.ext))}
        </>
      );
    case 'linked':
      return (
        <>
          {title('Your extension is connected')}
          {text(
            state.email
              ? `Connected as ${state.email}. Blocked sites and sessions now sync.`
              : 'Blocked sites and sessions now sync with your dashboard.',
          )}
          {big && (
            <Link
              href="/dashboard"
              className="mt-3 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Go to your dashboard
            </Link>
          )}
        </>
      );
    case 'error':
      return (
        <>
          {title("Couldn't connect the extension")}
          {text(state.message)}
          {state.ext ? button('Try again', () => onConnect(state.ext!)) : button('Try again', onRetry)}
        </>
      );
  }
}
