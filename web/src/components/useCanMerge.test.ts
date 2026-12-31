import { describe, expect, test, vi } from 'vitest';
import { askCanMerge } from './useCanMerge';

// Coordinator 2026-12-12: only a real answer is kept; a failed request is asked again.
describe('askCanMerge', () => {
  test('a network failure or a 500 is not remembered; a 200 then is', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(new Response('', { status: 500 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ canMerge: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await askCanMerge()).toBe(false);
    expect(await askCanMerge()).toBe(false);
    expect(await askCanMerge()).toBe(true);
    expect(await askCanMerge()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[2][0])).toContain('/api/admin/merge?can=1');
    vi.unstubAllGlobals();
  });

  // #679: not being allowed is a 200 { canMerge: false }, not a 403 in the browser.
  test('a 200 saying no is remembered as no', async () => {
    vi.resetModules();
    const { askCanMerge: ask } = await import('./useCanMerge');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ canMerge: false }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await ask()).toBe(false);
    expect(await ask()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
