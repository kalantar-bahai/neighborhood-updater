import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/access', () => ({ getNucleusPermissions: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import { getNucleusPermissions } from '@/lib/access';
import * as cn from '@/lib/clusterNotebook';
import { get, perms, send } from './routeTestSupport';
import * as activities from './activities/route';
import * as changes from './activities/changes/route';
import * as newPerson from './activities/new-person/route';

const act = (id: string, activityType: string, nucleusId = 'n1') => ({ id, activityType, nucleusId });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(getNucleusPermissions).mockResolvedValue(perms());
});

describe('activities GET', () => {
  it('lists one kind, with the group when includeChildren=1', async () => {
    vi.mocked(cn.getActivityList).mockResolvedValue({ nuclei: [{ id: 'n1', name: 'Maple Court' }], activities: [act('a1', 'cc'), act('a2', 'jyg'), act('a3', 'cc', 'n2')], pendingCreates: [{ id: 'c1' }], createAllowed: true } as never);
    const res = await activities.GET(get('activities', '?nucleus=Maple%20Court&type=cc&includeChildren=1'));
    expect(res.status).toBe(200);
    expect(cn.getActivityList).toHaveBeenCalledWith('Maple Court', true);
    const body = await res.json();
    expect(body.nuclei).toEqual([{ id: 'n1', name: 'Maple Court' }]);
    expect(body.activities.map((a: { id: string }) => a.id)).toEqual(['a1', 'a3']);
    expect(body.pendingCreates).toEqual([{ id: 'c1' }]);
    expect(body.createAllowed).toBe(true);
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

describe('activities GET study items', () => {
  it('lists the study items of the kind', async () => {
    vi.mocked(cn.getStudyItems).mockResolvedValue([{ name: 'Grade 1', shortName: 'G1', title: null, sequence: 1 }]);
    const res = await activities.GET(get('activities', '?nucleus=Maple%20Court&type=cc&items=1'));
    expect(cn.getStudyItems).toHaveBeenCalledWith('cc');
    expect(await res.json()).toEqual({ studyItems: [{ name: 'Grade 1', shortName: 'G1', title: null, sequence: 1 }] });
  });
});

describe('activities/changes POST', () => {
  const change = { id: 'c1', status: 'PENDING' };
  const post = (body: object) => changes.POST(send('activities/changes', 'POST', body));

  it('passes each action to cluster-notebook and returns the change', async () => {
    vi.mocked(cn.removeActivityPerson).mockResolvedValue(change as never);
    const res = await post({ nucleus: 'Maple Court', action: 'remove', activityId: 'a1', individualId: 'i1', role: 'FACILITATOR' });
    expect(cn.removeActivityPerson).toHaveBeenCalledWith('a1', 'i1', 'FACILITATOR');
    expect(await res.json()).toEqual({ change });
    vi.mocked(cn.completeStudyItem).mockResolvedValue(change as never);
    await post({ nucleus: 'Maple Court', action: 'complete', activityId: 'a1', endDate: '2026-12-03', marks: [], addedBefore: [], next: null });
    expect(cn.completeStudyItem).toHaveBeenCalledWith('a1', { endDate: '2026-12-03', marks: [], addedBefore: [], next: null });
    vi.mocked(cn.cancelActivityChange).mockResolvedValue(change as never);
    await post({ nucleus: 'Maple Court', action: 'cancel', changeId: 'c1' });
    expect(cn.cancelActivityChange).toHaveBeenCalledWith('c1');
  });

  it("creates at the named nucleus, by the id cluster-notebook gives it, never one from the request", async () => {
    vi.mocked(cn.getNucleusGroup).mockResolvedValue({ childCount: 0, nuclei: [{ id: 'n-maple', name: 'Maple Court' }] } as never);
    vi.mocked(cn.createActivity).mockResolvedValue(change as never);
    await post({ nucleus: 'Maple Court', nucleusId: 'n-other', action: 'create', activityType: 'cc', startDate: '2026-12-04', studyItem: 'Grade 1', facilitators: ['i1'], participants: [] });
    expect(cn.createActivity).toHaveBeenCalledWith({ activityType: 'cc', nucleusId: 'n-maple', startDate: '2026-12-04', studyItem: 'Grade 1', facilitators: ['i1'], participants: [] });
  });

  it('refuses a bad body before asking anyone', async () => {
    const res = await post({ nucleus: 'Maple Court', action: 'add', activityId: 'a1', individualId: 'i1', role: 'TEACHER' });
    expect(res.status).toBe(400);
    expect(getNucleusPermissions).not.toHaveBeenCalled();
  });

  it("shows cluster-notebook's refusal in plain words", async () => {
    vi.mocked(cn.addActivityPerson).mockRejectedValue(new cn.ClusterNotebookCodedError('x', 'PERSON_NOT_IN_SRP', 'x'));
    const res = await post({ nucleus: 'Maple Court', action: 'add', activityId: 'a1', individualId: 'i1', role: 'PARTICIPANT' });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("That person isn't in SRP yet, so they can't be added here yet.");
  });
});

describe('activities/new-person', () => {
  const body = { nucleus: 'Maple Court', firstName: 'Gil', familyName: 'Example', sex: 'MALE', estimatedBirthYear: 2017 };
  const setting = { id: 's-maple', name: 'Maple Court', type: 'SETTING', locality: 'Chapel Hill', cluster: 'Triangle', localityId: 'l-ch', homeNucleus: null };
  const ctx = (location: object | null) => ({ location, moveOutPlace: null, isHome: false, inSrp: false, srpPlace: null });

  beforeEach(() => {
    vi.mocked(cn.createIndividual).mockResolvedValue({ id: 'i-new', firstName: 'Gil' } as never);
    vi.mocked(cn.moveIndividuals).mockResolvedValue([] as never);
    vi.mocked(cn.updatePersonDetails).mockResolvedValue({} as never);
  });

  it("GET says whether to ask for a locality, with the cluster's localities when it must", async () => {
    vi.mocked(cn.getMoveContext).mockResolvedValue(ctx(setting) as never);
    expect(await (await newPerson.GET(get('activities/new-person', '?nucleus=Maple%20Court'))).json()).toEqual({ ask: false, localities: [] });
    vi.mocked(cn.getMoveContext).mockResolvedValue(ctx({ ...setting, type: 'CLUSTER', locality: null }) as never);
    vi.mocked(cn.getLocationOptions).mockResolvedValue([{ id: 'l-ch', name: 'Chapel Hill', settings: [] }] as never);
    expect(await (await newPerson.GET(get('activities/new-person', '?nucleus=North%20Area'))).json()).toEqual({ ask: true, localities: [{ id: 'l-ch', name: 'Chapel Hill' }] });
    expect(cn.getLocationOptions).toHaveBeenCalledWith('Triangle');
  });

  it("POST creates them, places them at the nucleus's own place, and sets what SRP needs", async () => {
    vi.mocked(cn.getMoveContext).mockResolvedValue(ctx(setting) as never);
    const res = await newPerson.POST(send('activities/new-person', 'POST', body));
    expect(await res.json()).toEqual({ person: { id: 'i-new', name: 'Gil Example' } });
    expect(cn.createIndividual).toHaveBeenCalledWith('Gil', 'Maple Court');
    expect(cn.moveIndividuals).toHaveBeenCalledWith(['i-new'], 's-maple', false);
    expect(cn.updatePersonDetails).toHaveBeenCalledWith('i-new', null, { familyName: 'Example', sex: 'MALE', estimatedBirthYear: 2017 });
  });

  it('without a place of its own, needs a locality of the cluster, and refuses before creating anyone', async () => {
    vi.mocked(cn.getMoveContext).mockResolvedValue(ctx(null) as never);
    vi.mocked(cn.getNucleusFields).mockResolvedValue({ cluster: { name: 'Triangle' } } as never);
    vi.mocked(cn.getLocationOptions).mockResolvedValue([{ id: 'l-ch', name: 'Chapel Hill', settings: [] }] as never);
    expect((await newPerson.POST(send('activities/new-person', 'POST', body))).status).toBe(400);
    expect((await newPerson.POST(send('activities/new-person', 'POST', { ...body, localityId: 'elsewhere' }))).status).toBe(400);
    expect(cn.createIndividual).not.toHaveBeenCalled();
    await newPerson.POST(send('activities/new-person', 'POST', { ...body, localityId: 'l-ch' }));
    expect(cn.moveIndividuals).toHaveBeenCalledWith(['i-new'], 'l-ch', false);
  });

  it('a step failing after they exist says so, with their id, so the details can be finished', async () => {
    vi.mocked(cn.getMoveContext).mockResolvedValue(ctx(setting) as never);
    vi.mocked(cn.updatePersonDetails).mockRejectedValue(new Error('upstream down'));
    const res = await newPerson.POST(send('activities/new-person', 'POST', body));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ person: { id: 'i-new', name: 'Gil Example' }, incomplete: "Gil Example was added, but not all of their details were saved. Add their details, then try again." });
  });

  it('refuses a bad form before asking anyone', async () => {
    const res = await newPerson.POST(send('activities/new-person', 'POST', { ...body, sex: '' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Choose female or male.');
    expect(getNucleusPermissions).not.toHaveBeenCalled();
  });
});
