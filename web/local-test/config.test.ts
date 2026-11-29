import { describe, expect, test } from 'vitest';
import { appEnv, backendEnv, clerkKeys, parseKeyFile } from './config.mjs';

// Made-up keys, built from pieces so they don't look like real ones to the secret scanner.
const publishable = (kind: string, host: string) => ['pk', kind, Buffer.from(`${host}$`).toString('base64')].join('_');
const secret = (kind: string) => ['sk', kind, 'x'.repeat(24)].join('_');
const vars = (pk: string, sk: string) => ({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk, CLERK_SECRET_KEY: sk });
const good = vars(publishable('test', 'made-up-1.clerk.accounts.dev'), secret('test'));

describe('parseKeyFile', () => {
  test('reads KEY=value lines, skipping comments, blanks, quotes and "export"', () => {
    expect(parseKeyFile('# note\n\nA=1\nexport B="two"\n C = \'3\' \r\n')).toEqual({ A: '1', B: 'two', C: '3' });
  });
});

describe('clerkKeys', () => {
  test('takes test keys and works out the issuer', () => {
    expect(clerkKeys(good).issuer).toBe('https://made-up-1.clerk.accounts.dev');
  });
  test.each([
    ['a live publishable key', vars(publishable('live', 'made-up-1.clerk.accounts.dev'), secret('test'))],
    ['a live secret key', vars(good.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, secret('live'))],
    ['a publishable key for another host', vars(publishable('test', 'clerk.example.com'), secret('test'))],
    ['a missing key', vars(good.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY, '')],
  ])('refuses %s, without repeating it', (_name, bad) => {
    let message = '';
    try { clerkKeys(bad); } catch (e) { message = (e as Error).message; }
    expect(message).not.toBe('');
    for (const value of Object.values(bad)) if (value) expect(message).not.toContain(value);
  });
});

const inherited = {
  PATH: '/bin', DATABASE_URL: 'postgresql://elsewhere/real', CLERK_SECRET_KEY: 'inherited', CLERK_JWT_KEY: 'inherited',
  NEXT_PUBLIC_CLERK_DOMAIN: 'inherited', CLUSTER_NOTEBOOK_URL: 'https://example.com', SRP_SOMETHING: 'inherited', PGHOST: 'elsewhere',
};

describe('backendEnv', () => {
  test('points at the throwaway database and drops anything inherited', () => {
    expect(backendEnv(inherited, 'https://made-up-1.clerk.accounts.dev')).toEqual({
      PATH: '/bin', DATABASE_URL: 'postgresql+psycopg://localhost/cn_fake',
      CLERK_ISSUER: 'https://made-up-1.clerk.accounts.dev', REQUEST_LOG: 'off',
    });
  });
});

describe('appEnv', () => {
  test('uses the test keys and the local API only', () => {
    const env = appEnv(inherited, clerkKeys(good));
    expect(env).toEqual({
      PATH: '/bin', ...good, CLUSTER_NOTEBOOK_URL: 'http://localhost:8124',
      NEXT_PUBLIC_CLERK_SIGN_IN_URL: '/sign-in',
    });
  });
});
