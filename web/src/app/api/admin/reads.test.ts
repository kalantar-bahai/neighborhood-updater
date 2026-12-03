import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get } from '../routeTestSupport';
import * as reads from './reads/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ id: 'c1', name: 'North' }, { id: 'c2', name: 'South' }]);
});

describe('admin reads GET', () => {
  it("lists only the named cluster's localities", async () => {
    vi.mocked(cn.getLastReads).mockResolvedValue([{ cluster: 'North', locality: 'A' }, { cluster: 'South', locality: 'B' }] as never);
    const res = await reads.GET(get('admin/reads', '?cluster=North'));
    expect(await res.json()).toEqual({ reads: [{ cluster: 'North', locality: 'A' }] });
  });
});
