import { describe, expect, test, vi } from 'vitest';
import { askCanMerge } from './useCanMerge';

// Coordinator 2026-12-12: only a real answer (200 or 403) is kept; a failed request is asked again.
describe('askCanMerge', () => {
  test('a network failure or a 500 is not remembered; a 200 then is', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Response('', { status: 500 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await askCanMerge()).toBe(false);
    expect(await askCanMerge()).toBe(false);
    expect(await askCanMerge()).toBe(true);
    expect(await askCanMerge()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    vi.unstubAllGlobals();
  });
});
