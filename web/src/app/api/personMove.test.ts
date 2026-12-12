import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { send } from './routeTestSupport';
import { POST } from './person-move/route';

const place = { id: 'loc1', name: 'Birchfield', type: 'SETTING', locality: 'Testville', cluster: 'Test Cluster', localityId: 'l1', homeNucleus: 'Birchfield' };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getMoveContext).mockResolvedValue({ location: place } as never);
});

// Q191 part B2: Move / Add to a nucleus from the person view, the whole household together.
describe('person-move POST', () => {
  it("moves them, with their household, to the nucleus's own place", async () => {
    vi.mocked(cn.moveIndividuals).mockResolvedValue([{ individual: { id: 'p1' }, moved: true, code: null }] as never);
    const res = await POST(send('person-move', 'POST', { individualId: 'p1', nucleus: 'Birchfield' }));
    expect(res.status).toBe(200);
    expect(cn.moveIndividuals).toHaveBeenCalledWith(['p1'], 'loc1', true);
  });
  it('a refusal comes back in words', async () => {
    vi.mocked(cn.moveIndividuals).mockResolvedValue([{ individual: { id: 'p1' }, moved: false, code: 'FORBIDDEN' }] as never);
    const res = await POST(send('person-move', 'POST', { individualId: 'p1', nucleus: 'Birchfield' }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("You can't move this person");
  });
  it('a nucleus with no place of its own: nothing is moved', async () => {
    vi.mocked(cn.getMoveContext).mockResolvedValue({ location: { ...place, type: 'CLUSTER', locality: null } } as never);
    const res = await POST(send('person-move', 'POST', { individualId: 'p1', nucleus: 'Example Network' }));
    expect(res.status).toBe(400);
    expect(cn.moveIndividuals).not.toHaveBeenCalled();
  });
  it('signed out: 401; missing person or nucleus: 400', async () => {
    expect((await POST(send('person-move', 'POST', { individualId: 'p1' }))).status).toBe(400);
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await POST(send('person-move', 'POST', { individualId: 'p1', nucleus: 'Birchfield' }))).status).toBe(401);
    expect(cn.moveIndividuals).not.toHaveBeenCalled();
  });
});
