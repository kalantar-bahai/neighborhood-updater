import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError } from '@/lib/clusterNotebook';
import { send } from './routeTestSupport';
import { PATCH } from './person-details/route';
import { POST as SUGGEST } from './address-nucleus/route';

const place = { id: 'loc2', name: 'Cedar Hollow', type: 'SETTING', locality: 'Testville', cluster: 'Test Cluster', localityId: 'l1', homeNucleus: 'Cedar Hollow' };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getMoveContext).mockResolvedValue({ location: place } as never);
  vi.mocked(cn.updatePersonDetails).mockResolvedValue({ canEdit: true } as never);
});

// Q191 part C: Edit details saves the address and a change of neighborhood in one save (cluster-notebook #433).
describe('person-details PATCH with a neighborhood', () => {
  it("sends the nucleus's place as moveTo, in the same save", async () => {
    const res = await PATCH(send('person-details', 'PATCH', { individualId: 'p1', patch: { address: '22 Sample Court' }, moveToNucleus: 'Cedar Hollow' }));
    expect(res.status).toBe(200);
    expect(cn.updatePersonDetails).toHaveBeenCalledWith('p1', null, { address: '22 Sample Court' }, 'loc2');
  });
  it('without a neighborhood, saves as before', async () => {
    await PATCH(send('person-details', 'PATCH', { individualId: 'p1', patch: { address: 'x' } }));
    expect(cn.updatePersonDetails).toHaveBeenCalledWith('p1', null, { address: 'x' }, null);
  });
  it('a neighborhood with no place of its own: nothing is saved', async () => {
    vi.mocked(cn.getMoveContext).mockResolvedValue({ location: { ...place, type: 'CLUSTER', locality: null } } as never);
    const res = await PATCH(send('person-details', 'PATCH', { individualId: 'p1', patch: {}, moveToNucleus: 'Example Network' }));
    expect(res.status).toBe(400);
    expect(cn.updatePersonDetails).not.toHaveBeenCalled();
  });
  it('a refused move refuses the whole save, in words', async () => {
    vi.mocked(cn.updatePersonDetails).mockRejectedValue(new ClusterNotebookCodedError('x', 'OTHER_CLUSTER', 'x', {}));
    const res = await PATCH(send('person-details', 'PATCH', { individualId: 'p1', patch: {}, moveToNucleus: 'Cedar Hollow' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('This person is in another cluster.');
  });
});

describe('address-nucleus POST (the address in the body, never the URL)', () => {
  it('returns the suggestion for the person and the address', async () => {
    vi.mocked(cn.suggestNucleusForAddress).mockResolvedValue({ nucleus: { id: 'n2', name: 'Cedar Hollow' }, source: 'STREET', building: null, street: 'Sample Court' } as never);
    const res = await SUGGEST(send('address-nucleus', 'POST', { individualId: 'p1', address: '22 Sample Court' }));
    expect((await res.json()).suggestion.nucleus.name).toBe('Cedar Hollow');
    expect(cn.suggestNucleusForAddress).toHaveBeenCalledWith({ individualId: 'p1' }, '22 Sample Court');
  });
  it('for someone not made yet, by cluster', async () => {
    vi.mocked(cn.suggestNucleusForAddress).mockResolvedValue(null);
    await SUGGEST(send('address-nucleus', 'POST', { cluster: 'Test Cluster', address: '22 Sample Court' }));
    expect(cn.suggestNucleusForAddress).toHaveBeenCalledWith({ cluster: 'Test Cluster' }, '22 Sample Court');
  });
  it('nothing to ask without both, or signed out', async () => {
    expect((await SUGGEST(send('address-nucleus', 'POST', { individualId: 'p1' }))).status).toBe(400);
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await SUGGEST(send('address-nucleus', 'POST', { individualId: 'p1', address: 'x' }))).status).toBe(401);
    expect(cn.suggestNucleusForAddress).not.toHaveBeenCalled();
  });
});
