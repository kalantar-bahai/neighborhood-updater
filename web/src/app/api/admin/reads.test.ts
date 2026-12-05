import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError } from '@/lib/clusterNotebook';
import { get, send } from '../routeTestSupport';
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
    expect((await res.json()).reads).toEqual([{ cluster: 'North', locality: 'A' }]);
  });

  it("also lists the cluster's ten newest read requests (#311)", async () => {
    vi.mocked(cn.getLastReads).mockResolvedValue([] as never);
    vi.mocked(cn.getSrpReadRequests).mockResolvedValue([{ id: 'r1' }] as never);
    const res = await reads.GET(get('admin/reads', '?cluster=North'));
    expect(await res.json()).toEqual({ reads: [], requests: [{ id: 'r1' }] });
    expect(cn.getSrpReadRequests).toHaveBeenCalledWith('North', 10);
  });
});

describe('admin reads POST (#311)', () => {
  it('asks for a read of a locality in the cluster', async () => {
    vi.mocked(cn.getLastReads).mockResolvedValue([{ cluster: 'North', locality: 'A' }] as never);
    vi.mocked(cn.requestSrpRead).mockResolvedValue({ id: 'r1' } as never);
    const res = await reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'request', locality: 'A', fullRosters: true }));
    expect(res.status).toBe(200);
    expect(cn.requestSrpRead).toHaveBeenCalledWith('A', true);
  });

  it("refuses a locality that isn't in the named cluster", async () => {
    vi.mocked(cn.getLastReads).mockResolvedValue([{ cluster: 'South', locality: 'B' }] as never);
    const res = await reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'request', locality: 'B' }));
    expect(res.status).toBe(400);
    expect(cn.requestSrpRead).not.toHaveBeenCalled();
  });

  it('resumes or abandons a request by id', async () => {
    vi.mocked(cn.resumeSrpRead).mockResolvedValue({ id: 'r1' } as never);
    vi.mocked(cn.abandonSrpRead).mockResolvedValue({ id: 'r1' } as never);
    expect((await reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'resume', id: 'r1' }))).status).toBe(200);
    expect((await reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'abandon', id: 'r1' }))).status).toBe(200);
    expect(cn.resumeSrpRead).toHaveBeenCalledWith('r1');
    expect(cn.abandonSrpRead).toHaveBeenCalledWith('r1');
  });

  it('refuses an unknown action', async () => {
    const res = await reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'delete', id: 'r1' }));
    expect(res.status).toBe(400);
  });

  it("words cluster-notebook's refusals", async () => {
    vi.mocked(cn.getLastReads).mockResolvedValue([{ cluster: 'North', locality: 'A' }] as never);
    vi.mocked(cn.requestSrpRead).mockRejectedValue(new ClusterNotebookCodedError('x', 'READ_OPEN', 'x'));
    const res = await reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'request', locality: 'A' }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('A read of this locality is already waiting, running or paused.');
  });
});
