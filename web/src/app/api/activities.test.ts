import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/access', () => ({ getNucleusPermissions: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import { getNucleusPermissions } from '@/lib/access';
import * as cn from '@/lib/clusterNotebook';
import { get, perms } from './routeTestSupport';
import * as activities from './activities/route';

const act = (id: string, activityType: string, nucleusId = 'n1') => ({ id, activityType, nucleusId });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(getNucleusPermissions).mockResolvedValue(perms());
});

describe('activities GET', () => {
  it('lists one kind, with the group when includeChildren=1', async () => {
    vi.mocked(cn.getActivityList).mockResolvedValue({ nuclei: [{ id: 'n1', name: 'Maple Court' }], activities: [act('a1', 'cc'), act('a2', 'jyg'), act('a3', 'cc', 'n2')] } as never);
    const res = await activities.GET(get('activities', '?nucleus=Maple%20Court&type=cc&includeChildren=1'));
    expect(res.status).toBe(200);
    expect(cn.getActivityList).toHaveBeenCalledWith('Maple Court', true);
    const body = await res.json();
    expect(body.nuclei).toEqual([{ id: 'n1', name: 'Maple Court' }]);
    expect(body.activities.map((a: { id: string }) => a.id)).toEqual(['a1', 'a3']);
  });

  it('reads only this nucleus without includeChildren', async () => {
    vi.mocked(cn.getActivityList).mockResolvedValue({ nuclei: [], activities: [] } as never);
    await activities.GET(get('activities', '?nucleus=Maple%20Court&type=sc'));
    expect(cn.getActivityList).toHaveBeenCalledWith('Maple Court', false);
  });

  it('one activity, 404 when it is not there or not visible', async () => {
    vi.mocked(cn.getActivity).mockResolvedValueOnce(act('a1', 'cc') as never).mockResolvedValueOnce(null);
    const one = await activities.GET(get('activities', '?nucleus=Maple%20Court&type=cc&activity=a1'));
    expect(await one.json()).toEqual({ activity: act('a1', 'cc') });
    const gone = await activities.GET(get('activities', '?nucleus=Maple%20Court&type=cc&activity=a9'));
    expect(gone.status).toBe(404);
  });

  it('refuses a missing nucleus or a kind it does not show', async () => {
    expect((await activities.GET(get('activities', '?type=cc'))).status).toBe(400);
    expect((await activities.GET(get('activities', '?nucleus=Maple%20Court&type=dg'))).status).toBe(400);
    expect(cn.getActivityList).not.toHaveBeenCalled();
  });
});
