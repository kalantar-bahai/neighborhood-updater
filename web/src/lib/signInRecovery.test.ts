import { describe, expect, test } from 'vitest';
import { REFRESH_KEY, refreshStep, returnPath, shouldRefresh, signInUrl } from './signInRecovery';

// #621 (as tutor-tracker #99): a page reloaded after a long idle, whose token ran out and couldn't be refreshed on the
// server, must not loop between the page and a blank /sign-in.
describe('shouldRefresh', () => {
  const session = ['__session', '__client_uat'];
  test('the reload after expiry: the token ran out and the server could not refresh it, with a session cookie', () => {
    expect(shouldRefresh('session-token-expired-refresh-missing-refresh-token', session)).toBe(true);
    expect(shouldRefresh('session-token-expired-refresh-non-eligible-no-refresh-cookie', ['__session_Ab12', '__client_uat_Ab12'])).toBe(true);
  });
  test('no session cookie: Clerk\'s sign-in, as today', () => {
    expect(shouldRefresh('session-token-expired-refresh-missing-refresh-token', ['__client_uat'])).toBe(false);
    expect(shouldRefresh('session-token-expired-refresh-missing-refresh-token', [])).toBe(false);
  });
  test('any other reason (missing token, verification failure, none): as today', () => {
    for (const r of ['session-token-and-uat-missing', 'session-token-nbf', 'unexpected-error', '', null]) expect(shouldRefresh(r, session)).toBe(false);
  });
});

describe('returnPath', () => {
  const origin = 'https://nucleus.example.org';
  test('a path on this site, or a full URL on it', () => {
    expect(returnPath('/admin', origin)).toBe('/admin');
    expect(returnPath('/admin/merge?keep=p1&remove=p2', origin)).toBe('/admin/merge?keep=p1&remove=p2');
    expect(returnPath(`${origin}/admin?x=1`, origin)).toBe('/admin?x=1');
  });
  test('anything else: home', () => {
    for (const r of [null, '', 'https://elsewhere.example.com/admin', '//elsewhere.example.com/x', '/sign-in', '/sign-in/factor-one', `${origin}/sign-in`, 'admin', 'javascript:alert(1)'])
      expect(returnPath(r, origin)).toBe('/');
  });
});

describe('refreshStep', () => {
  const now = 1_000_000;
  test('waits for Clerk to load', () => expect(refreshStep({ loaded: false, signedIn: false, lastAt: null, now })).toBe('wait'));
  test('no session in the browser: Clerk\'s sign-in', () => expect(refreshStep({ loaded: true, signedIn: false, lastAt: null, now })).toBe('sign-in'));
  test('a session: refresh', () => expect(refreshStep({ loaded: true, signedIn: true, lastAt: null, now })).toBe('refresh'));
  test('a second refresh within a minute: the card, never a loop', () => {
    expect(refreshStep({ loaded: true, signedIn: true, lastAt: now - 30_000, now })).toBe('card');
    expect(refreshStep({ loaded: true, signedIn: true, lastAt: now - 61_000, now })).toBe('refresh');
  });
  test('the key is ours', () => expect(REFRESH_KEY).toMatch(/^nucleus-/));
});

test('signInUrl: the page to come back to', () => {
  expect(signInUrl('/admin')).toBe('/sign-in?redirect_url=%2Fadmin');
});
