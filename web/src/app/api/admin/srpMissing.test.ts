import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError } from '@/lib/clusterNotebook';
import { get, send } from '../routeTestSupport';
import * as missing from './srp-missing/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ id: 'c1', name: 'North' }]);
});

describe('admin srp-missing (#319)', () => {
  it("GET lists the cluster's people possibly deleted in SRP", async () => {
    vi.mocked(cn.getSrpPeopleMissing).mockResolvedValue([{ individualId: 'i1' }] as never);
    const res = await missing.GET(get('admin/srp-missing', '?cluster=North'));
    expect(await res.json()).toEqual({ people: [{ individualId: 'i1' }] });
    expect(cn.getSrpPeopleMissing).toHaveBeenCalledWith('North');
  });

  it("POST deletes someone on this cluster's list", async () => {
    vi.mocked(cn.getSrpPeopleMissing).mockResolvedValue([{ individualId: 'i1' }] as never);
    vi.mocked(cn.resolveSrpPersonMissing).mockResolvedValue({ individualId: 'i1', outcome: 'DELETED' });
    const res = await missing.POST(send('admin/srp-missing', 'POST', { cluster: 'North', individualId: 'i1', outcome: 'DELETED' }));
    expect(res.status).toBe(200);
    expect(cn.resolveSrpPersonMissing).toHaveBeenCalledWith('i1', 'DELETED');
  });

  it("POST refuses someone not on this cluster's list, without sending", async () => {
    vi.mocked(cn.getSrpPeopleMissing).mockResolvedValue([{ individualId: 'i2' }] as never);
    const res = await missing.POST(send('admin/srp-missing', 'POST', { cluster: 'North', individualId: 'i1', outcome: 'DELETED' }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('This person is no longer on the list. The list has been refreshed.');
    expect(cn.resolveSrpPersonMissing).not.toHaveBeenCalled();
  });

  it('POST marks someone as moved out', async () => {
    vi.mocked(cn.getSrpPeopleMissing).mockResolvedValue([{ individualId: 'i1' }] as never);
    vi.mocked(cn.resolveSrpPersonMissing).mockResolvedValue({ individualId: 'i1', outcome: 'MOVED_OUT' });
    const res = await missing.POST(send('admin/srp-missing', 'POST', { cluster: 'North', individualId: 'i1', outcome: 'MOVED_OUT' }));
    expect(res.status).toBe(200);
    expect(cn.resolveSrpPersonMissing).toHaveBeenCalledWith('i1', 'MOVED_OUT');
  });

  it('POST refuses any other outcome', async () => {
    const res = await missing.POST(send('admin/srp-missing', 'POST', { cluster: 'North', individualId: 'i1', outcome: 'HIDDEN' }));
    expect(res.status).toBe(400);
    expect(cn.resolveSrpPersonMissing).not.toHaveBeenCalled();
  });

  it("words cluster-notebook's refusals", async () => {
    vi.mocked(cn.getSrpPeopleMissing).mockResolvedValue([{ individualId: 'i1' }] as never);
    vi.mocked(cn.resolveSrpPersonMissing).mockRejectedValue(new ClusterNotebookCodedError('x', 'NOT_MISSING', 'x'));
    let res = await missing.POST(send('admin/srp-missing', 'POST', { cluster: 'North', individualId: 'i1', outcome: 'DELETED' }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("A newer SRP read found this person, so they weren't removed. The list has been refreshed.");
    vi.mocked(cn.resolveSrpPersonMissing).mockRejectedValue(new ClusterNotebookCodedError('x', 'APP_USER', 'x'));
    res = await missing.POST(send('admin/srp-missing', 'POST', { cluster: 'North', individualId: 'i1', outcome: 'DELETED' }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("This person uses the app or has made changes here, so they can't be removed.");
  });
});
