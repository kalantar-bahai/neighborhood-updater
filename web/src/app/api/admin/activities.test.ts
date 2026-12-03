import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError } from '@/lib/clusterNotebook';
import { get, send } from '../routeTestSupport';
import * as activities from './activities/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ id: 'c-north', name: 'North' }]);
});

describe('admin activities', () => {
  it("GET reads the cluster's unlinked activities by its id, and its places for the picker", async () => {
    vi.mocked(cn.getUnlinkedActivities).mockResolvedValue([{ id: 'a1' }] as never);
    vi.mocked(cn.getAdminPlaces).mockResolvedValue([{ id: 'n1', name: 'Maple Court', type: 'nucleus', parentId: null, parentName: null, inSrp: false }]);
    const res = await activities.GET(get('admin/activities', '?cluster=North'));
    expect(res.status).toBe(200);
    expect(cn.getUnlinkedActivities).toHaveBeenCalledWith('c-north');
    expect(cn.getAdminPlaces).toHaveBeenCalledWith('North');
    expect(await res.json()).toEqual({ activities: [{ id: 'a1' }], places: [{ id: 'n1', name: 'Maple Court', type: 'nucleus', parentId: null, parentName: null, inSrp: false }] });
  });

  it('POST links, DELETE unlinks, each returning the activity', async () => {
    vi.mocked(cn.linkActivity).mockResolvedValue({ id: 'a1', nucleusId: 'n1' } as never);
    const linked = await activities.POST(send('admin/activities', 'POST', { cluster: 'North', activityId: 'a1', nucleusId: 'n1' }));
    expect(cn.linkActivity).toHaveBeenCalledWith('a1', 'n1');
    expect(await linked.json()).toEqual({ activity: { id: 'a1', nucleusId: 'n1' } });
    vi.mocked(cn.unlinkActivity).mockResolvedValue({ id: 'a1', nucleusId: null } as never);
    await activities.DELETE(send('admin/activities', 'DELETE', { cluster: 'North', activityId: 'a1' }));
    expect(cn.unlinkActivity).toHaveBeenCalledWith('a1');
  });

  it('needs the ids', async () => {
    expect((await activities.POST(send('admin/activities', 'POST', { cluster: 'North', activityId: 'a1' }))).status).toBe(400);
    expect((await activities.DELETE(send('admin/activities', 'DELETE', { cluster: 'North' }))).status).toBe(400);
    expect(cn.linkActivity).not.toHaveBeenCalled();
  });

  it("shows cluster-notebook's refusal in plain words", async () => {
    vi.mocked(cn.linkActivity).mockRejectedValue(new ClusterNotebookCodedError('x', 'ACTIVITY_LINKED_BY_SRP', 'x'));
    const res = await activities.POST(send('admin/activities', 'POST', { cluster: 'North', activityId: 'a1', nucleusId: 'n1' }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('SRP already places this activity on a nucleus, so it needs no link here.');
  });
});
