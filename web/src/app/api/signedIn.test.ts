import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

// #510: whether someone is signed in, with a token good enough to pass on, is asked in one place (lib/routeAuth).
test('no route checks the sign-in by itself', () => {
  const routes = readdirSync(__dirname, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('route.ts'));
  expect(routes.length).toBeGreaterThan(50);
  const source = (f: string) => readFileSync(join(__dirname, f), 'utf8');
  expect(routes.filter(f => /\bauth\(\)|@clerk\/nextjs\/server/.test(source(f)))).toEqual([]);
  expect(routes.filter(f => !/requireSignedIn|requireAdmin/.test(source(f)))).toEqual([]);
});
