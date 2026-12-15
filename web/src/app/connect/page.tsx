'use client';

import { Nav } from '@/components/Nav';
import { ExtensionConnect } from '@/components/ExtensionConnect';

// The extension opens this page right after it is installed (and from its
// popup when it isn't connected). Signed-out visitors are sent to sign up
// first and come back here; then the extension is linked automatically.
export default function ConnectPage() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <div className="rounded-lg border border-border bg-card p-6">
          <ExtensionConnect variant="page" auto />
        </div>
      </main>
    </div>
  );
}
