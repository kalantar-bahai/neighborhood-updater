import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get, send } from './routeTestSupport';
import { GET, POST } from './person-new/route';

const place = { id: 'loc2', name: 'Cedar Hollow', type: 'SETTING', locality: 'Testville', cluster: 'Test Cluster', localityId: 'l1', homeNucleus: 'Cedar Hollow' };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getMoveContext).mockResolvedValue({ location: place } as never);
  vi.mocked(cn.createPerson).mockResolvedValue({ canEdit: true } as never);
  vi.mocked(cn.newPersonTemplate).mockResolvedValue({ canEdit: true } as never);
  vi.mocked(cn.getClusters).mockResolvedValue([
    { name: 'Test Cluster', myPermissions: { createableEntityTypes: ['individual', 'nucleus'] } },
    { name: 'Other Cluster', myPermissions: { createableEntityTypes: ['nucleus'] } },
  ] as never);
  vi.mocked(cn.getNucleusFields).mockResolvedValue({ cluster: { name: 'Test Cluster' } } as never);
});

// Q195: "Add “name”…" is offered only where the user may create a person in that cluster (createableEntityTypes).
describe('person-new ?can', () => {
  it('by cluster', async () => {
    expect(await (await GET(get('person-new', '?can=1&cluster=Test%20Cluster'))).json()).toEqual({ cluster: 'Test Cluster', only: null });
    expect(await (await GET(get('person-new', '?can=1&cluster=Other%20Cluster'))).json()).toEqual({ cluster: null, only: null });
  });
  it("by a nucleus: its cluster's", async () => {
    expect(await (await GET(get('person-new', '?can=1&nucleus=Maple%20Court'))).json()).toEqual({ cluster: 'Test Cluster', only: null });
    expect(cn.getNucleusFields).toHaveBeenCalledWith('Maple Court');
    expect(cn.newPersonTemplate).not.toHaveBeenCalled();
    expect(cn.getPersonNuclei).not.toHaveBeenCalled();
  });
  // Q201: a role on a neighborhood lets them add people into it (or one under it) only.
  it('by a nucleus, allowed only by neighborhood: the neighborhoods they may add into', async () => {
    vi.mocked(cn.getNucleusFields).mockResolvedValue({ cluster: { name: 'Other Cluster' } } as never);
    vi.mocked(cn.getPersonNuclei).mockResolvedValue([
      { name: 'Maple Court', nucleusType: 'Neighborhood', cluster: { name: 'Other Cluster' }, myPermissions: { createableEntityTypes: ['individual'] } },
      { name: 'Elm Park', nucleusType: 'Neighborhood', cluster: { name: 'Other Cluster' }, myPermissions: { createableEntityTypes: [] } },
    ] as never);
    expect(await (await GET(get('person-new', '?can=1&nucleus=Maple%20Court'))).json()).toEqual({ cluster: 'Other Cluster', only: ['Maple Court'] });
    expect(await (await GET(get('person-new', '?can=1&nucleus=Elm%20Park'))).json()).toEqual({ cluster: null, only: null });
  });
});

// Add person (coordinator 2026-12-12): one form, one Save, all or nothing (cluster-notebook createPerson).
describe('person-new', () => {
  it('GET: the template for the cluster', async () => {
    const res = await GET(get('person-new', '?cluster=Test%20Cluster'));
    expect((await res.json()).details).toEqual({ canEdit: true });
    expect(cn.newPersonTemplate).toHaveBeenCalledWith('Test Cluster');
  });
  it('POST: the patch and the chosen neighborhood\'s place in one call', async () => {
    const res = await POST(send('person-new', 'POST', { cluster: 'Test Cluster', patch: { firstName: 'Ana', address: '22 Sample Court' }, moveToNucleus: 'Cedar Hollow' }));
    expect(res.status).toBe(200);
    expect(cn.createPerson).toHaveBeenCalledWith('Test Cluster', { firstName: 'Ana', address: '22 Sample Court' }, 'loc2');
  });
  it('POST without a neighborhood: placed at the cluster', async () => {
    await POST(send('person-new', 'POST', { cluster: 'Test Cluster', patch: { firstName: 'Ana' } }));
    expect(cn.createPerson).toHaveBeenCalledWith('Test Cluster', { firstName: 'Ana' }, null);
    expect(cn.getMoveContext).not.toHaveBeenCalled();
  });
  it('a refusal in words; nothing made', async () => {
    vi.mocked(cn.createPerson).mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    const res = await POST(send('person-new', 'POST', { cluster: 'Test Cluster', patch: { firstName: 'Ana' } }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("You can't add people in this cluster.");
  });
  it('signed out or missing parts: nothing asked', async () => {
    expect((await POST(send('person-new', 'POST', { patch: { firstName: 'Ana' } }))).status).toBe(400);
    expect((await GET(get('person-new', ''))).status).toBe(400);
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await GET(get('person-new', '?cluster=x'))).status).toBe(401);
    expect(cn.createPerson).not.toHaveBeenCalled();
    expect(cn.newPersonTemplate).not.toHaveBeenCalled();
  });
});

// Q195 (coordinator 2026-12-12): for a class, group or study circle, a locality may be chosen too (as NewPersonForm
// allowed when the nucleus has no place of its own); createPerson's moveTo takes its Location.id.
describe('person-new localities', () => {
  it("GET ?localities: the cluster's", async () => {
    vi.mocked(cn.getLocationOptions).mockResolvedValue([{ id: 'l1', name: 'Chapel Hill', extra: 1 }] as never);
    expect(await (await GET(get('person-new', '?localities=1&cluster=Test%20Cluster'))).json()).toEqual({ localities: [{ id: 'l1', name: 'Chapel Hill' }] });
    expect(cn.getLocationOptions).toHaveBeenCalledWith('Test Cluster');
  });
  it('POST with a locality: its id is the moveTo', async () => {
    await POST(send('person-new', 'POST', { cluster: 'Test Cluster', patch: { firstName: 'Ana' }, moveToLocation: 'l1' }));
    expect(cn.createPerson).toHaveBeenCalledWith('Test Cluster', { firstName: 'Ana' }, 'l1');
    expect(cn.getMoveContext).not.toHaveBeenCalled();
  });
});
