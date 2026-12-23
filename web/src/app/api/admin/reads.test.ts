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
const place = (locality: string, o: object = {}) => ({ locality, readable: true, firstReadDone: true, handMadePlaces: [], openRequest: null, lastCount: null, ...o });
const ask = (o: object) => reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'request', ...o }));

describe('admin reads GET', () => {
  it("lists only the named cluster's localities", async () => {
    vi.mocked(cn.getLastReads).mockResolvedValue([{ cluster: 'North', locality: 'A' }, { cluster: 'South', locality: 'B' }] as never);
    const res = await reads.GET(get('admin/reads', '?cluster=North'));
    expect((await res.json()).reads).toEqual([{ cluster: 'North', locality: 'A' }]);
  });

  it("also lists the cluster's ten newest read requests (#311)", async () => {
    vi.mocked(cn.getLastReads).mockResolvedValue([] as never);
    vi.mocked(cn.getSrpReadRequests).mockResolvedValue([{ id: 'r1' }] as never);
    vi.mocked(cn.getSrpReadLocalities).mockResolvedValue([{ locality: 'A' }] as never);
    vi.mocked(cn.getSrpReadGroups).mockResolvedValue([{ id: 'g1' }] as never);
    const res = await reads.GET(get('admin/reads', '?cluster=North'));
    expect(await res.json()).toEqual({ reads: [], requests: [{ id: 'r1' }], localities: [{ locality: 'A' }], groups: [{ id: 'g1' }] });
    expect(cn.getSrpReadGroups).toHaveBeenCalledWith('North', 5);
    expect(cn.getSrpReadLocalities).toHaveBeenCalledWith('North');
    expect(cn.getSrpReadRequests).toHaveBeenCalledWith('North', 10);
  });
});

// #559: how many first reads a read of all localities includes, from cluster-notebook's plan (their #604).
describe('admin reads GET ?plan=', () => {
  const plan = (what: string) => reads.GET(get('admin/reads', `?cluster=North&plan=${what}`));
  // #561: and what it would skip, in the card's words, and how many it would ask for: cluster-notebook's rule.
  it("answers the plan's first reads, what it asks for and what it skips, and reads nothing else", async () => {
    vi.mocked(cn.getSrpClusterReadPlan).mockResolvedValue({
      asks: [{ locality: 'A', firstRead: true }, { locality: 'B', firstRead: false }], firstReads: 1,
      skipped: [{ locality: 'C', reason: 'EARLIER_PART_NEVER_READ' }, { locality: 'D', reason: 'NOT_READABLE' }],
    } as never);
    const res = await plan('ACTIVITIES');
    expect(await res.json()).toEqual({ firstReads: 1, asks: 2, skipped: ['Skipped, not open for reading yet: 1.', 'Skipped, read neighborhoods and people first: C.'] });
    expect(cn.getSrpClusterReadPlan).toHaveBeenCalledWith('North', 'ACTIVITIES');
    expect(cn.getLastReads).not.toHaveBeenCalled();
  });
  it('refuses a count or an unknown choice', async () => {
    expect((await plan('COUNT')).status).toBe(400);
    expect((await plan('BOGUS')).status).toBe(400);
    expect(cn.getSrpClusterReadPlan).not.toHaveBeenCalled();
  });
});

describe('admin reads POST (#311)', () => {
  // na #468: one locality or all of them, and what to read.
  it('asks for one locality, and what to read', async () => {
    vi.mocked(cn.getSrpReadLocalities).mockResolvedValue([place('A')] as never);
    const res = await ask({ locality: 'A', what: 'ACTIVITIES' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ asked: ['A'], refused: [] });
    expect(cn.requestSrpRead).toHaveBeenCalledWith('North', 'A', 'ACTIVITIES');
  });

  it('a count goes to any locality held, readable or not, with hand-made neighborhoods or not', async () => {
    vi.mocked(cn.getSrpReadLocalities).mockResolvedValue([place('A', { readable: false, firstReadDone: false, handMadePlaces: ['X'] })] as never);
    expect((await ask({ locality: 'A', what: 'COUNT' })).status).toBe(200);
    expect(cn.requestSrpCount).toHaveBeenCalledWith('North', 'A');
    expect(cn.requestSrpRead).not.toHaveBeenCalled();
  });

  // #554 (cluster-notebook #596/#601): all localities is one cluster read; cluster-notebook picks and skips them.
  it('all localities: one cluster read, with what it skipped', async () => {
    vi.mocked(cn.getSrpReadLocalities).mockResolvedValue([place('A'), place('B')] as never);
    vi.mocked(cn.requestSrpClusterRead).mockResolvedValue({
      id: 'g1', requests: [{ locality: 'B' }, { locality: 'C' }], skipped: [{ locality: 'A', reason: 'REQUEST_OPEN' }, { locality: 'D', reason: 'EARLIER_PART_NEVER_READ' }],
    } as never);
    const res = await ask({ all: true, what: 'ACTIVITIES' });
    expect(await res.json()).toEqual({ asked: ['B', 'C'], refused: [], skipped: ['Skipped, already asked for: A.', 'Skipped, read neighborhoods and people first: D.'] });
    expect(cn.requestSrpClusterRead).toHaveBeenCalledWith('North', 'ACTIVITIES');
    expect(cn.requestSrpRead).not.toHaveBeenCalled();
  });

  it("words the cluster read's refusals", async () => {
    vi.mocked(cn.getSrpReadLocalities).mockResolvedValue([place('A')] as never);
    const refusal = async (code: string) => {
      vi.mocked(cn.requestSrpClusterRead).mockRejectedValue(new ClusterNotebookCodedError('x', code, 'x'));
      const res = await ask({ all: true, what: 'EVERYTHING' });
      expect(res.status).toBe(409);
      return (await res.json()).error;
    };
    expect(await refusal('NOTHING_TO_READ')).toBe('Nothing to read: every locality was skipped.');
    expect(await refusal('CLUSTER_NOT_SERVED')).toBe("Reads of SRP aren't set up for this cluster yet.");
  });

  // A count of all localities stays one count per locality, from here (no cluster count in cluster-notebook).
  it('all localities, count only: one count per locality; a refusal is said per locality', async () => {
    vi.mocked(cn.getSrpReadLocalities).mockResolvedValue([place('A'), place('B', { firstReadDone: false }), place('C'), place('D', { readable: false })] as never);
    vi.mocked(cn.requestSrpCount).mockImplementation(async (_, l) => { if (l === 'A') throw new ClusterNotebookCodedError('x', 'READ_OPEN', 'x'); return {} as never; });
    const res = await ask({ all: true, what: 'COUNT' });
    expect(await res.json()).toEqual({ asked: ['B', 'C', 'D'], refused: [{ locality: 'A', error: 'A read of this locality is already waiting, running or paused.' }] });
    expect(vi.mocked(cn.requestSrpCount).mock.calls).toEqual([['North', 'A'], ['North', 'B'], ['North', 'C'], ['North', 'D']]);
    expect(cn.requestSrpClusterRead).not.toHaveBeenCalled();
  });

  it("refuses a locality not in the cluster, one not readable, and an unknown choice", async () => {
    vi.mocked(cn.getSrpReadLocalities).mockResolvedValue([place('A'), place('D', { readable: false })] as never);
    for (const o of [{ locality: 'B', what: 'EVERYTHING' }, { locality: 'D', what: 'EVERYTHING' }, { locality: 'A', what: 'BOGUS' }, { locality: 'A' }]) expect((await ask(o)).status).toBe(400);
    expect(cn.requestSrpRead).not.toHaveBeenCalled();
  });

  // Owner 2026-12-18: an update of the cluster and locality details, always of the cluster the card is for.
  it('reads the cluster itself, and words its refusals', async () => {
    vi.mocked(cn.requestSrpLocalities).mockResolvedValue({ id: 'r1' } as never);
    const read = () => reads.POST(send('admin/reads', 'POST', { cluster: 'South', action: 'cluster' }));
    expect((await read()).status).toBe(200);
    expect(cn.requestSrpLocalities).toHaveBeenCalledWith('South');
    const refusal = async (code: string) => { vi.mocked(cn.requestSrpLocalities).mockRejectedValue(new ClusterNotebookCodedError('x', code, 'x')); return (await (await read()).json()).error; };
    expect(await refusal('READ_OPEN')).toBe('The cluster and locality details are already being updated.');
    expect(await refusal('CLUSTER_NOT_SERVED')).toBe("Reads of SRP aren't set up for this cluster yet.");
  });

  it('resumes or abandons a request by id', async () => {
    vi.mocked(cn.resumeSrpRead).mockResolvedValue({ id: 'r1' } as never);
    vi.mocked(cn.abandonSrpRead).mockResolvedValue({ id: 'r1' } as never);
    expect((await reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'resume', id: 'r1' }))).status).toBe(200);
    expect((await reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'abandon', id: 'r1' }))).status).toBe(200);
    expect(cn.resumeSrpRead).toHaveBeenCalledWith('r1');
    expect(cn.abandonSrpRead).toHaveBeenCalledWith('r1');
  });

  // #481: cluster-notebook's abandon also takes a waiting request (their #511).
  it('cancels a waiting request; too late is said so', async () => {
    const cancel = () => reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'cancel', id: 'r1' }));
    vi.mocked(cn.abandonSrpRead).mockResolvedValue({ id: 'r1' } as never);
    expect((await cancel()).status).toBe(200);
    expect(cn.abandonSrpRead).toHaveBeenCalledWith('r1');
    vi.mocked(cn.abandonSrpRead).mockRejectedValue(new ClusterNotebookCodedError('x', 'NOT_PAUSED', 'x'));
    const late = await cancel();
    expect(late.status).toBe(409);
    expect((await late.json()).error).toBe('Too late to cancel: it has already started.');
  });

  it('refuses an unknown action', async () => {
    const res = await reads.POST(send('admin/reads', 'POST', { cluster: 'North', action: 'delete', id: 'r1' }));
    expect(res.status).toBe(400);
  });

  it("words cluster-notebook's refusals", async () => {
    vi.mocked(cn.getSrpReadLocalities).mockResolvedValue([place('A')] as never);
    const refusal = async (code: string, what = 'ACTIVITIES') => {
      vi.mocked(cn.requestSrpRead).mockRejectedValue(new ClusterNotebookCodedError('x', code, 'x'));
      const res = await ask({ locality: 'A', what });
      expect(res.status).toBe(409);
      return (await res.json()).error;
    };
    expect(await refusal('READ_OPEN')).toBe('A read of this locality is already waiting, running or paused.');
    expect(await refusal('EARLIER_PART_NEVER_READ')).toBe('Read neighborhoods and people first.');
    expect(await refusal('EARLIER_PART_NEVER_READ', 'ROSTERS')).toBe('Read neighborhoods, people and activities first.');
    expect(await refusal('HAND_MADE_PLACES')).toBe('It has hand-made neighborhoods. Compare them with SRP first.');
  });
});
