import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/access', () => ({ getNucleusPermissions: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import { getNucleusPermissions } from '@/lib/access';
import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError } from '@/lib/clusterNotebook';
import { get, NONE, perms, send } from './routeTestSupport';
import * as route from './area-includes/route';

// A made-up Area (North Side) with one included piece (Birch Row - N) and one it may add (Elm Court - N).
const birch = { id: 'n1', name: 'Birch Row - N', parentName: 'Birch Row', locality: 'Elmtown' };
const elm = { id: 'n2', name: 'Elm Court - N', parentName: 'Elm Court', locality: 'Elmtown' };
const locA = { id: 'l1', name: 'Locality A', nucleusCount: 3, peopleNotInNucleus: 41, byName: true, county: null };
const area = { id: 'a1', includes: { nuclei: [birch], others: 0, localities: [locA], counties: [{ name: 'County C', localityCount: 4 }] } };
const candidates = { nuclei: [elm], localities: [{ id: 'l2', name: 'Locality B' }], counties: [{ name: 'County D', localityCount: 2 }] };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(getNucleusPermissions).mockResolvedValue(perms());
  vi.mocked(cn.getAreaIncludes).mockResolvedValue(area);
  vi.mocked(cn.getIncludeCandidates).mockResolvedValue(candidates);
  for (const f of [cn.addAreaIncludes, cn.removeAreaIncludes, cn.addAreaLocalities, cn.removeAreaLocalities, cn.addAreaCounties, cn.removeAreaCounties]) vi.mocked(f).mockResolvedValue(undefined);
});

describe('/api/area-includes (#550)', () => {
  it('reads what an Area includes, without the candidates', async () => {
    const res = await route.GET(get('area-includes', '?nucleus=North%20Side'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ includes: area.includes });
    expect(cn.getAreaIncludes).toHaveBeenCalledWith('North Side');
    expect(cn.getIncludeCandidates).not.toHaveBeenCalled();
  });

  it('reads what it may add on its own, for the picker', async () => {
    const res = await route.GET(get('area-includes', '?nucleus=North%20Side&candidates=1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ candidates });
    expect(cn.getAreaIncludes).not.toHaveBeenCalled();
  });

  it('a failed candidate search is an error of its own', async () => {
    vi.mocked(cn.getIncludeCandidates).mockRejectedValue(new Error('boom'));
    expect((await route.GET(get('area-includes', '?nucleus=North%20Side&candidates=1'))).status).toBe(502);
    expect((await route.GET(get('area-includes', '?nucleus=North%20Side'))).status).toBe(200);
  });

  it('needs read access, and a name', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(NONE);
    expect((await route.GET(get('area-includes', '?nucleus=North%20Side'))).status).toBe(403);
    expect((await route.GET(get('area-includes'))).status).toBe(400);
  });

  it('adds, then removes, by the Area id, and answers with a fresh read', async () => {
    const res = await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', add: ['n2'], remove: ['n1'] }));
    expect(res.status).toBe(200);
    expect(cn.addAreaIncludes).toHaveBeenCalledWith('a1', ['n2']);
    expect(cn.removeAreaIncludes).toHaveBeenCalledWith('a1', ['n1']);
    expect(vi.mocked(cn.addAreaIncludes).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(cn.removeAreaIncludes).mock.invocationCallOrder[0]);
    expect(cn.getAreaIncludes).toHaveBeenCalledTimes(2);
    expect(await res.json()).toEqual({ includes: area.includes });
  });

  it('sends nothing for an empty side, and refuses a body with neither', async () => {
    await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', add: ['n2'], remove: [] }));
    expect(cn.removeAreaIncludes).not.toHaveBeenCalled();
    expect((await route.POST(send('area-includes', 'POST', { nucleus: 'North Side' }))).status).toBe(400);
  });

  it('needs edit access on the Area', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canWrite: false }));
    expect((await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', add: ['n2'] }))).status).toBe(403);
    expect(cn.addAreaIncludes).not.toHaveBeenCalled();
  });

  it.each([
    ['AREA_IN_AREA', 'Elm Court - N is an Area or holds one.'],
    ['NOT_IN_AREA_PLACE', "Elm Court - N isn't in this Area's locality."],
    ['OTHER_CLUSTER', 'Elm Court - N is in another cluster.'],
  ])('names the nucleus a refusal is about (%s)', async (code, error) => {
    vi.mocked(cn.addAreaIncludes).mockRejectedValue(new ClusterNotebookCodedError('m', code, 'u', { nucleusId: 'n2' }));
    const res = await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', add: ['n2'] }));
    expect([400, 409]).toContain(res.status);
    expect((await res.json()).error).toBe(error);
  });

  // #626 (cluster-notebook #742): localities, on a cluster Area.
  it('adds and removes localities, adds before removes', async () => {
    const res = await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', addLocalities: ['l2'], removeLocalities: ['l1'] }));
    expect(res.status).toBe(200);
    expect(cn.addAreaLocalities).toHaveBeenCalledWith('a1', ['l2']);
    expect(cn.removeAreaLocalities).toHaveBeenCalledWith('a1', ['l1']);
    expect(vi.mocked(cn.addAreaLocalities).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(cn.removeAreaLocalities).mock.invocationCallOrder[0]);
    expect(cn.addAreaIncludes).not.toHaveBeenCalled();
    expect(cn.removeAreaIncludes).not.toHaveBeenCalled();
  });

  it('nuclei and localities together: both adds before either remove', async () => {
    await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', add: ['n2'], remove: ['n1'], addLocalities: ['l2'], removeLocalities: ['l1'] }));
    const order = (f: unknown) => vi.mocked(f as () => void).mock.invocationCallOrder[0];
    expect(Math.max(order(cn.addAreaIncludes), order(cn.addAreaLocalities))).toBeLessThan(Math.min(order(cn.removeAreaIncludes), order(cn.removeAreaLocalities)));
  });

  it.each([
    ['AREA_IN_LOCALITY', 'Only a cluster Area can include a locality.'],
    ['NOT_A_LOCALITY', "That isn't a locality any more. Reload."],
    ['OTHER_CLUSTER', 'One of them is in another cluster.'],
  ])('a refused locality (%s)', async (code, error) => {
    vi.mocked(cn.addAreaLocalities).mockRejectedValue(new ClusterNotebookCodedError('m', code, 'u', {}));
    const res = await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', addLocalities: ['l2'] }));
    expect([400, 409]).toContain(res.status);
    expect((await res.json()).error).toBe(error);
  });

  // #631 (cluster-notebook #751): whole counties, by name, on a cluster Area.
  it('adds and removes counties: every add before any remove', async () => {
    const res = await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', add: ['n2'], addCounties: ['County D'], removeCounties: ['County C'], removeLocalities: ['l1'] }));
    expect(res.status).toBe(200);
    expect(cn.addAreaCounties).toHaveBeenCalledWith('a1', ['County D']);
    expect(cn.removeAreaCounties).toHaveBeenCalledWith('a1', ['County C']);
    const order = (f: unknown) => vi.mocked(f as () => void).mock.invocationCallOrder[0];
    expect(Math.max(order(cn.addAreaIncludes), order(cn.addAreaCounties))).toBeLessThan(Math.min(order(cn.removeAreaLocalities), order(cn.removeAreaCounties)));
    expect(cn.addAreaLocalities).not.toHaveBeenCalled();
  });

  it('counties alone are a change; empty names are dropped', async () => {
    expect((await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', removeCounties: ['County C', ''] }))).status).toBe(200);
    expect(cn.removeAreaCounties).toHaveBeenCalledWith('a1', ['County C']);
    expect(cn.addAreaCounties).not.toHaveBeenCalled();
  });

  it('a county with no locality of this cluster is named', async () => {
    vi.mocked(cn.addAreaCounties).mockRejectedValue(new ClusterNotebookCodedError('m', 'NOT_FOUND', 'u', { county: 'County D' }));
    const res = await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', addCounties: ['County D'] }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('No locality of this cluster is in County D.');
  });

  it("a locality refusal keeps its own words when counties are sent too", async () => {
    vi.mocked(cn.addAreaLocalities).mockRejectedValue(new ClusterNotebookCodedError('m', 'AREA_IN_LOCALITY', 'u', {}));
    const res = await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', addLocalities: ['l2'], addCounties: ['County D'] }));
    expect((await res.json()).error).toBe('Only a cluster Area can include a locality.');
    expect(cn.addAreaCounties).not.toHaveBeenCalled();
  });

  it('a county refused for being off the cluster', async () => {
    vi.mocked(cn.addAreaCounties).mockRejectedValue(new ClusterNotebookCodedError('m', 'AREA_IN_LOCALITY', 'u', {}));
    const res = await route.POST(send('area-includes', 'POST', { nucleus: 'North Side', addCounties: ['County D'] }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('Only a cluster Area can include a county.');
  });
});
