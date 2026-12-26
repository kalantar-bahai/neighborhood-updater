'use client';

import { useEffect, useState } from 'react';
import { SignIn, SignOutButton, useAuth } from '@clerk/nextjs';
import { REFRESH_KEY, refreshStep } from '@/lib/signInRecovery';

const BUTTON: React.CSSProperties = { minHeight: 44, padding: '0 16px', fontSize: 15, borderRadius: 6, border: '1px solid #cbd5e0', background: '#fff', cursor: 'pointer' };

// /sign-in after a reload whose token ran out (#621): a fresh token from Clerk in the browser, then back to the page.
// No session in the browser: Clerk's sign-in. A refresh that fails, or a second within a minute: a card, never a loop.
export default function RefreshSession({ returnTo }: { returnTo: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [failed, setFailed] = useState(false);
  const step = refreshStep({ loaded: isLoaded, signedIn: Boolean(isSignedIn), lastAt: null, now: 0 });

  // A promise chain, so no state is set at once in the effect (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (step !== 'refresh') return;
    const lastAt = Number(window.sessionStorage.getItem(REFRESH_KEY)) || null;
    const now = Date.now();
    if (refreshStep({ loaded: true, signedIn: true, lastAt, now }) === 'card') { void Promise.resolve().then(() => setFailed(true)); return; }
    window.sessionStorage.setItem(REFRESH_KEY, String(now));
    void getToken({ skipCache: true }).then(
      token => { if (token) window.location.replace(returnTo); else setFailed(true); },
      () => setFailed(true),
    );
  }, [step, getToken, returnTo]);

  if (step === 'sign-in') return <SignIn />;
  if (failed) {
    return (
      <div role="alert" style={{ maxWidth: 360, padding: 20, border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff', textAlign: 'center' }}>
        <p style={{ margin: '0 0 12px' }}>Signing in didn&apos;t work.</p>
        <SignOutButton redirectUrl="/sign-in"><button type="button" style={BUTTON}>Sign out</button></SignOutButton>
      </div>
    );
  }
  return <p aria-live="polite">Signing you in again…</p>;
}
