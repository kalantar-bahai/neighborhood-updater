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

describe('activities GET on a place page (#538)', () => {
  it('gives what waits and who may add, one activity, or the items, without a nucleus', async () => {
    const meta = { pendingCreates: [{ id: 'c1' }], createAllowed: true, peopleNotInSrpAllowed: false };
    vi.mocked(cn.getPlaceActivityMeta).mockResolvedValue(meta as never);
    const res = await activities.GET(get('activities?place=l1&type=cc'));
    expect(await res.json()).toEqual(meta);
    expect(cn.getPlaceActivityMeta).toHaveBeenCalledWith('l1');
    vi.mocked(cn.getActivity).mockResolvedValueOnce(act('a1', 'cc') as never);
    expect((await activities.GET(get('activities?place=l1&type=cc&activity=a1'))).status).toBe(200);
    vi.mocked(cn.getPlaceActivityMeta).mockResolvedValue(null);
    expect((await activities.GET(get('activities?place=gone&type=cc'))).status).toBe(404);
    expect(getNucleusPermissions).not.toHaveBeenCalled();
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
    // Q69: the bin, deleting someone added by mistake (cluster-notebook #783).
    vi.mocked(cn.deletePersonFromActivity).mockResolvedValue(change as never);
    await post({ nucleus: 'Maple Court', action: 'deletePerson', activityId: 'a1', individualId: 'i1', role: 'PARTICIPANT' });
    expect(cn.deletePersonFromActivity).toHaveBeenCalledWith('a1', 'i1', 'PARTICIPANT');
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

  it('on a place page (#538): cluster-notebook decides who may change its activities (#583), and a create is at its locality', async () => {
    vi.mocked(cn.dismissActivityChange).mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    expect((await post({ place: 'l1', action: 'dismiss', changeId: 'c1' })).status).toBe(403);
    vi.mocked(cn.createActivity).mockResolvedValue(change as never);
    const create = { action: 'create', activityType: 'cc', startDate: '2026-12-04', studyItem: 'Grade 1', facilitators: ['i1'], participants: [] };
    expect((await post({ place: 'c1', locality: 'l2', ...create })).status).toBe(200);
    expect(cn.createActivity).toHaveBeenCalledWith({ activityType: 'cc', placeId: 'l2', startDate: '2026-12-04', studyItem: 'Grade 1', facilitators: ['i1'], participants: [] });
    expect(getNucleusPermissions).not.toHaveBeenCalled();
    expect(cn.getPlace).not.toHaveBeenCalled();
  });

  // #637: a delete, from any activity page; cluster-notebook decides who may (canDelete).
  it('deletes an activity, and words its refusals', async () => {
    vi.mocked(cn.deleteActivity).mockResolvedValue({ id: 'c9', status: 'DONE', code: 'DELETED_HERE' } as never);
    const res = await post({ nucleus: 'Maple Court', action: 'delete', activityId: 'a1' });
    expect(cn.deleteActivity).toHaveBeenCalledWith('a1');
    expect(await res.json()).toEqual({ change: { id: 'c9', status: 'DONE', code: 'DELETED_HERE' } });
    expect((await post({ place: 'l1', action: 'delete', activityId: 'a1' })).status).toBe(200);
    expect((await post({ nucleus: 'Maple Court', action: 'delete' })).status).toBe(400);
    vi.mocked(cn.deleteActivity).mockRejectedValue(new cn.ClusterNotebookCodedError('x', 'PART_OF_MERGE', 'x'));
    const merge = await post({ nucleus: 'Maple Court', action: 'delete', activityId: 'a1' });
    expect(merge.status).toBe(409);
    expect((await merge.json()).error).toBe('This activity is part of a merge. Finish or stop the merge under Merge people on the Admin page first.');
    vi.mocked(cn.deleteActivity).mockRejectedValue(new cn.ClusterNotebookCodedError('x', 'ALREADY_ASKED', 'x'));
    expect((await (await post({ nucleus: 'Maple Court', action: 'delete', activityId: 'a1' })).json()).error).toBe('Its delete has already been asked for.');
  });

  // #647 (cluster-notebook #767): a finished activity, its dates, and a completed item.
  it('passes each finished-activity change to cluster-notebook', async () => {
    for (const f of ['addToEndedActivity', 'removeFromEndedActivity', 'setEndedActivityCurrent', 'setActivityDates', 'setStudyItemDates', 'setItemFacilitator', 'removeItemFacilitator', 'removeFromStudyItem'] as const) {
      vi.mocked(cn[f]).mockResolvedValue(change as never);
    }
    const base = { nucleus: 'Maple Court', activityId: 'a1' };
    await post({ ...base, action: 'endedAdd', individualId: 'i1', role: 'PARTICIPANT', coFacilitator: false, items: null, completed: true });
    expect(cn.addToEndedActivity).toHaveBeenCalledWith({ activityId: 'a1', individualId: 'i1', role: 'PARTICIPANT', coFacilitator: false, items: null, completed: true });
    await post({ ...base, action: 'endedRemove', individualId: 'i1', role: 'FACILITATOR' });
    expect(cn.removeFromEndedActivity).toHaveBeenCalledWith('a1', 'i1', 'FACILITATOR');
    await post({ ...base, action: 'endedCurrent', individualId: 'i1', role: 'FACILITATOR', current: false });
    expect(cn.setEndedActivityCurrent).toHaveBeenCalledWith('a1', 'i1', 'FACILITATOR', false);
    await post({ place: 'l1', activityId: 'a1', action: 'dates', startDate: '2026-01-05', endDate: null });
    expect(cn.setActivityDates).toHaveBeenCalledWith('a1', '2026-01-05', null);
    const item = { studyItem: 'Grade 1', itemStart: '2025-09-07' };
    await post({ ...base, ...item, action: 'itemDates', startDate: '2025-09-01', endDate: '2026-05-30' });
    expect(cn.setStudyItemDates).toHaveBeenCalledWith({ activityId: 'a1', ...item, startDate: '2025-09-01', endDate: '2026-05-30' });
    await post({ ...base, ...item, action: 'itemFacilitatorAdd', individualId: 'i2', coFacilitator: false });
    expect(cn.setItemFacilitator).toHaveBeenCalledWith({ activityId: 'a1', ...item, individualId: 'i2', coFacilitator: false });
    await post({ ...base, ...item, action: 'removeFromItem', individualId: 'i3', role: 'PARTICIPANT' });
    expect(cn.removeFromStudyItem).toHaveBeenCalledWith({ activityId: 'a1', ...item, individualId: 'i3', role: 'PARTICIPANT' });
    const res = await post({ ...base, ...item, action: 'itemFacilitatorRemove', individualId: 'i2' });
    expect(cn.removeItemFacilitator).toHaveBeenCalledWith({ activityId: 'a1', ...item, individualId: 'i2' });
    expect(await res.json()).toEqual({ change });
  });

  it("words a finished-activity refusal in activity-ui's words", async () => {
    vi.mocked(cn.addToEndedActivity).mockRejectedValue(new cn.ClusterNotebookCodedError('x', 'PERSON_NOT_IN_SRP', 'x'));
    const res = await post({ nucleus: 'Maple Court', activityId: 'a1', action: 'endedAdd', individualId: 'i1', role: 'PARTICIPANT', coFacilitator: false, items: null, completed: null });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('Push them to SRP first.');
    vi.mocked(cn.setStudyItemDates).mockRejectedValue(new cn.ClusterNotebookCodedError('x', 'ITEM_NOT_ALL_COMPLETED', 'x'));
    const dates = await post({ nucleus: 'Maple Court', activityId: 'a1', action: 'itemDates', studyItem: 'Grade 1', itemStart: null, startDate: '2025-09-01', endDate: '2026-05-30' });
    expect(dates.status).toBe(409);
    expect((await dates.json()).error).toMatch(/^Its dates change only once everyone on it is marked completed/);
    vi.mocked(cn.setActivityDates).mockRejectedValue(new cn.ClusterNotebookCodedError('x', 'START_AFTER_ITEM', 'x'));
    expect((await post({ nucleus: 'Maple Court', activityId: 'a1', action: 'dates', startDate: '2026-01-05', endDate: null })).status).toBe(400);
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

