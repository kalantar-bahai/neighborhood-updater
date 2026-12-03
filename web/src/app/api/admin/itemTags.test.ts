import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get } from '../routeTestSupport';
import * as itemTags from './item-tags/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ id: 'c1', name: 'North' }]);
});

describe('admin item-tags GET', () => {
  it("lists the cluster's tags to fix, and tells browsers not to keep it (it names people)", async () => {
    vi.mocked(cn.getItemTagsToFix).mockResolvedValue([{ individualId: 'i1' }] as never);
    const res = await itemTags.GET(get('admin/item-tags', '?cluster=North'));
    expect(cn.getItemTagsToFix).toHaveBeenCalledWith('North');
    expect(await res.json()).toEqual({ tags: [{ individualId: 'i1' }] });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});
