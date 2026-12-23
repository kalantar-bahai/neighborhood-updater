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
const area = { id: 'a1', includes: { nuclei: [birch], others: 0 } };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(getNucleusPermissions).mockResolvedValue(perms());
  vi.mocked(cn.getAreaIncludes).mockResolvedValue(area);
  vi.mocked(cn.getIncludeCandidates).mockResolvedValue([elm]);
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
    expect(await res.json()).toEqual({ candidates: [elm] });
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
});
