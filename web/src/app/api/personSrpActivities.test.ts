import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookForbiddenError } from '@/lib/clusterNotebook';
import { send } from './routeTestSupport';
import { POST } from './person-srp-activities/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ id: 'c1', name: 'North' }]);
});

describe('person-srp-activities POST (#323)', () => {
  it('signed out: 401, nothing asked', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await POST(send('person-srp-activities', 'POST', { individualId: 'i1' }))).status).toBe(401);
    expect(cn.checkSrpActivities).not.toHaveBeenCalled();
  });
  it('needs a person', async () => {
    expect((await POST(send('person-srp-activities', 'POST', {}))).status).toBe(400);
    expect(cn.checkSrpActivities).not.toHaveBeenCalled();
  });
  it("asks for a check and returns its state", async () => {
    vi.mocked(cn.checkSrpActivities).mockResolvedValue({ status: 'PENDING' } as never);
    const res = await POST(send('person-srp-activities', 'POST', { individualId: 'i1' }));
    expect(await res.json()).toEqual({ srpActivities: { status: 'PENDING' } });
    expect(cn.checkSrpActivities).toHaveBeenCalledWith('i1');
  });
  it('only an Administrator may ask (#327): 403, nothing asked', async () => {
    vi.mocked(cn.getAdminClusters).mockResolvedValue([]);
    const res = await POST(send('person-srp-activities', 'POST', { individualId: 'i1' }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('Only an Administrator can check SRP here.');
    expect(cn.checkSrpActivities).not.toHaveBeenCalled();
  });
  it('a refusal is a 403', async () => {
    vi.mocked(cn.checkSrpActivities).mockRejectedValue(new ClusterNotebookForbiddenError('no'));
    const res = await POST(send('person-srp-activities', 'POST', { individualId: 'i1' }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("You can't see this person's activities in SRP.");
  });
});
