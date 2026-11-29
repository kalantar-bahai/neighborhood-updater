import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { getClusters } from './nuclei';
import { ClusterNotebookForbiddenError } from './request';
import { auth } from '@clerk/nextjs/server';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

describe('request (token forwarding)', () => {
  test('forwards the Clerk session token as a bearer Authorization header', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { clusters: [] } }));
    await getClusters();
    const [, init] = mockFetch.mock.calls[0];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-token');
  });

  test('sends the request unauthenticated and warns when no Clerk session token is available', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(auth).mockResolvedValueOnce({ getToken: vi.fn(async () => null) } as never);
    mockFetch.mockResolvedValue(jsonResponse({ data: { clusters: [] } }));

    await expect(getClusters()).resolves.toEqual([]);

    const [, init] = mockFetch.mock.calls[0];
    expect('Authorization' in (init.headers as Record<string, string>)).toBe(false);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
  });
});

describe('request (permission errors)', () => {
  test('throws ClusterNotebookForbiddenError when a GraphQL error carries extensions.code FORBIDDEN', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      errors: [{ message: 'Not authenticated.', extensions: { code: 'FORBIDDEN' } }],
    }));

    await expect(getClusters()).rejects.toBeInstanceOf(ClusterNotebookForbiddenError);
  });

  test('throws a plain Error, not ClusterNotebookForbiddenError, for a GraphQL error without that code', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      errors: [{ message: 'nucleus name is required' }],
    }));

    const err = await getClusters().catch(e => e);
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(ClusterNotebookForbiddenError);
    expect(err.message).toContain('nucleus name is required');
  });
});
