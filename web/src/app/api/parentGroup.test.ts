import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/access', () => ({ getNucleusPermissions: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import { getNucleusPermissions } from '@/lib/access';
import * as cn from '@/lib/clusterNotebook';
import { get, perms } from './routeTestSupport';
import * as people from './people/route';
import * as families from './families/route';
import * as counts from './nucleus/counts/route';

// A made-up parent (Maple Court) and its child (Maple Annex), read through cluster-notebook's group (#189).
const ind = (id: string, firstName: string) => ({
  id, firstName, familyName: 'Example', middleNames: null, nickname: null, place: null, placeSync: null, inSrp: true, household: null,
});
const person = (id: string, firstName: string, nucleus: string) => ({
  individual: ind(id, firstName), address: null, roles: [], isResident: true, ageCategory: null, devotionalHost: null,
  participates: false, inSpaces: false, facilitates: false, participation: [], hidden: false, hide: null,
  nucleus: { id: `n-${nucleus}`, name: nucleus },
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(getNucleusPermissions).mockResolvedValue(perms());
  vi.mocked(cn.getMoveContext).mockResolvedValue({ location: null, moveOutPlace: null, isHome: false, inSrp: false, srpPlace: null });
});

describe('people GET', () => {
  it('with includeChildren=1 reads the group and tags each row with its own nucleus', async () => {
    vi.mocked(cn.getNucleusGroup).mockResolvedValue({ childCount: 1, nuclei: [], people: [person('p1', 'Ada', 'Maple Court'), person('p2', 'Ben', 'Maple Annex')] } as never);
    const res = await people.GET(get('people', '?nucleus=Maple%20Court&includeChildren=1'));
    expect(res.status).toBe(200);
    expect(cn.getNucleusGroup).toHaveBeenCalledWith('Maple Court', true, { people: true });
    expect(cn.getNucleusPeople).not.toHaveBeenCalled();
    const body = await res.json();
    expect(body.people.map((r: { name: string; nucleus: string }) => [r.name, r.nucleus])).toEqual([['Ada Example', 'Maple Court'], ['Ben Example', 'Maple Annex']]);
  });
  it('without it reads as today, every row belonging to the page', async () => {
    vi.mocked(cn.getNucleusPeople).mockResolvedValue([person('p1', 'Ada', 'Maple Court')] as never);
    const body = await (await people.GET(get('people', '?nucleus=Maple%20Court'))).json();
    expect(cn.getNucleusGroup).not.toHaveBeenCalled();
    expect(body.people[0].nucleus).toBe('Maple Court');
  });
  it('sends the address book for the same people (stage 4a), empty when there is none', async () => {
    const book = { streets: [{ name: 'Elm Street', key: 'elm st' }], buildings: [] };
    vi.mocked(cn.getNucleusPeople).mockResolvedValue([person('p1', 'Ada', 'Maple Court')] as never);
    vi.mocked(cn.getAddressBook).mockResolvedValue(book);
    expect((await (await people.GET(get('people', '?nucleus=Maple%20Court'))).json()).addressBook).toEqual(book);
    expect(cn.getAddressBook).toHaveBeenCalledWith('Maple Court', false);
    vi.mocked(cn.getAddressBook).mockResolvedValue(null);
    vi.mocked(cn.getNucleusGroup).mockResolvedValue({ childCount: 1, nuclei: [], people: [] } as never);
    expect((await (await people.GET(get('people', '?nucleus=Maple%20Court&includeChildren=1'))).json()).addressBook).toEqual({ streets: [], buildings: [] });
    expect(cn.getAddressBook).toHaveBeenLastCalledWith('Maple Court', true);
  });
});

describe('families GET', () => {
  it("with includeChildren=1 reads the group's households and people, each entry with its nucleus", async () => {
    const household = { id: 'h1', size: 1, address: null, srpState: 'IN_SRP', srpProblem: null, contact: ind('p2', 'Ben'), members: [ind('p2', 'Ben')], nucleus: { id: 'n2', name: 'Maple Annex' } };
    vi.mocked(cn.getNucleusGroup).mockResolvedValue({ childCount: 1, nuclei: [], households: [household], people: [person('p1', 'Ada', 'Maple Court')] } as never);
    const res = await families.GET(get('families', '?nucleus=Maple%20Court&includeChildren=1'));
    expect(cn.getNucleusGroup).toHaveBeenCalledWith('Maple Court', true, { people: true, households: true });
    const body = await res.json();
    expect(body.families.map((f: { title: string; nucleus: string }) => [f.title, f.nucleus])).toEqual([['Ada Example', 'Maple Court'], ['Ben Example', 'Maple Annex']]);
  });
});

describe('nucleus/counts GET', () => {
  it('always gives the child count; with includeChildren=1 also the group totals', async () => {
    vi.mocked(cn.getNucleusCounts).mockResolvedValue({ memberCount: 2, namedCounts: {} } as never);
    vi.mocked(cn.getNucleusGroup).mockResolvedValue({ childCount: 1, nuclei: [] } as never);
    let body = await (await counts.GET(get('nucleus/counts', '?name=Maple%20Court'))).json();
    expect(cn.getNucleusGroup).toHaveBeenLastCalledWith('Maple Court', false, {});
    expect(body.group).toEqual({ childCount: 1, nuclei: [] });
    body = await (await counts.GET(get('nucleus/counts', '?name=Maple%20Court&includeChildren=1'))).json();
    expect(cn.getNucleusGroup).toHaveBeenLastCalledWith('Maple Court', true, { counts: true, named: true });
    expect(body.memberCount).toBe(2);
  });
  it("a parent page's own view (includeChildren=0) reads the group without children, for its own named counts", async () => {
    vi.mocked(cn.getNucleusCounts).mockResolvedValue({ memberCount: 2, namedCounts: {} } as never);
    vi.mocked(cn.getNucleusGroup).mockResolvedValue({ childCount: 1, nuclei: [], namedCounts: { inConversation: 1 } } as never);
    const body = await (await counts.GET(get('nucleus/counts', '?name=Maple%20Court&includeChildren=0'))).json();
    expect(cn.getNucleusGroup).toHaveBeenLastCalledWith('Maple Court', false, { named: true });
    expect(body.group.namedCounts).toEqual({ inConversation: 1 });
  });
  it('with children, the group carries its named counts too', async () => {
    vi.mocked(cn.getNucleusCounts).mockResolvedValue({ memberCount: 2, namedCounts: {} } as never);
    vi.mocked(cn.getNucleusGroup).mockResolvedValue({ childCount: 1, nuclei: [] } as never);
    await counts.GET(get('nucleus/counts', '?name=Maple%20Court&includeChildren=1'));
    expect(cn.getNucleusGroup).toHaveBeenLastCalledWith('Maple Court', true, { counts: true, named: true });
  });
  it('a failing group read leaves the counts working, with no group', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(cn.getNucleusCounts).mockResolvedValue({ memberCount: 2, namedCounts: {} } as never);
    vi.mocked(cn.getNucleusGroup).mockRejectedValue(new Error('boom'));
    const res = await counts.GET(get('nucleus/counts', '?name=Maple%20Court&includeChildren=1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ memberCount: 2, namedCounts: {}, group: null });
  });
});
