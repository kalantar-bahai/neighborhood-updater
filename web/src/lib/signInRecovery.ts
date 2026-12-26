// #621 (as tutor-tracker #99). A page reloaded after a long idle sends a session token that has run out. When
// clerkMiddleware can't refresh it on the server (Clerk names that "session-token-expired-refresh-<why>"), the page is
// signed out and sends the browser to /sign-in. But the browser's Clerk session is still live, so <SignIn /> renders
// nothing and sends it back: every page reads blank. Instead /sign-in asks Clerk in the browser for a fresh token and
// goes back to the page. (Why the server has no refresh token is a Clerk or Vercel settings question, for the owner.)

// Clerk's own words for it (@clerk/backend AuthErrorReason.SessionTokenExpired, then "-refresh-<why>").
const EXPIRED = 'session-token-expired';

// Refresh in the browser: the token ran out and the request carried a session cookie (__session, or __session_<suffix>).
// Anything else (no cookie, a missing token, a verification failure) gets Clerk's sign-in, as before.
export function shouldRefresh(reason: string | null | undefined, cookieNames: string[]): boolean {
  return Boolean(reason?.startsWith(EXPIRED)) && cookieNames.some(n => n === '__session' || n.startsWith('__session_'));
}

// Where to go back to: a path on this site, not /sign-in; otherwise home.
export function returnPath(redirectUrl: string | null | undefined, origin: string): string {
  if (!redirectUrl) return '/';
  let url: URL;
  try { url = new URL(redirectUrl, origin); } catch { return '/'; }
  const onSite = url.origin === origin && (redirectUrl.startsWith('/') ? !redirectUrl.startsWith('//') : redirectUrl.startsWith(origin));
  if (!onSite || url.pathname === '/sign-in' || url.pathname.startsWith('/sign-in/')) return '/';
  return `${url.pathname}${url.search}`;
}

// The browser's next step. A second refresh within a minute means the first didn't hold: the card with Sign out.
export const REFRESH_KEY = 'nucleus-signin-refresh-at';
const AGAIN_MS = 60_000;
export type RefreshStep = 'wait' | 'sign-in' | 'refresh' | 'card';
export function refreshStep({ loaded, signedIn, lastAt, now }: { loaded: boolean; signedIn: boolean; lastAt: number | null; now: number }): RefreshStep {
  if (!loaded) return 'wait';
  if (!signedIn) return 'sign-in';
  return lastAt !== null && now - lastAt < AGAIN_MS ? 'card' : 'refresh';
}

// For a page's redirect to /sign-in, so a refresh comes back to it.
export const signInUrl = (path: string) => `/sign-in?redirect_url=${encodeURIComponent(path)}`;
