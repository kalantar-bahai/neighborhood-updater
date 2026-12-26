import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// #621: the reload-after-expiry path reaches RefreshSession, and the pages say where to come back to.
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
test('/sign-in refreshes on Clerk\'s expired reason with a session cookie, else Clerk\'s sign-in', () => {
  const s = src('./[[...sign-in]]/page.tsx');
  expect(s).toContain("const reason = h.get('x-clerk-auth-reason');");
  expect(s).toContain('const refresh = shouldRefresh(reason, names);');
  expect(s).toContain('{refresh ? <RefreshSession returnTo={returnPath(');
});
test('Admin and Merge come back to themselves', () => {
  expect(src('../admin/page.tsx')).toContain("redirect(signInUrl('/admin'));");
  expect(src('../admin/merge/page.tsx')).toContain('redirect(signInUrl(`/admin/merge');
});
