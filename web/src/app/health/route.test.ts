import { afterEach, describe, expect, it, vi } from 'vitest';

// Signed out: any Clerk call fails the test, so the route must answer without one.
vi.mock('@clerk/nextjs/server', () => ({
  auth: () => { throw new Error('health must not ask Clerk'); },
  currentUser: () => { throw new Error('health must not ask Clerk'); },
}));
const fetchSpy = vi.spyOn(globalThis, 'fetch');

import { GET } from './route';

afterEach(() => { vi.unstubAllEnvs(); fetchSpy.mockClear(); });

describe('GET /health', () => {
  it('reports the commit Vercel built', async () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'abc123def456');
    const res = GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ service: 'web', commit: 'abc123def456' });
  });

  it('reports a null commit when run outside Vercel', async () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '');
    expect(await GET().json()).toEqual({ service: 'web', commit: null });
  });

  it('answers signed out, calls nothing else, and is never cached', () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});
