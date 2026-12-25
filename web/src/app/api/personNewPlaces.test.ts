import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { GET } from './person-new/places/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
});

// A tutor's Add person: where they may add someone (cluster-notebook circleCreatePlaces).
describe('person-new/places', () => {
  it('GET: the places cluster-notebook gives', async () => {
    const places = [{ id: 's1', name: 'Maple Court', kind: 'NUCLEUS', locationId: 'l1', clusterName: 'Test Cluster' }];
    vi.mocked(cn.circleCreatePlaces).mockResolvedValue(places as never);
    const res = await GET();
    expect(res.status).toBe(200);
    expect((await res.json()).places).toEqual(places);
  });
  it('401 when signed out, and nothing is asked', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await GET()).status).toBe(401);
    expect(cn.circleCreatePlaces).not.toHaveBeenCalled();
  });
  it('a refusal is a 403, anything else a 502', async () => {
    vi.mocked(cn.circleCreatePlaces).mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    expect((await GET()).status).toBe(403);
    vi.mocked(cn.circleCreatePlaces).mockRejectedValue(new Error('boom'));
    expect((await GET()).status).toBe(502);
  });
});
