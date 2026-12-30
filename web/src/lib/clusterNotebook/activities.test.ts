import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import {
  addToEndedActivity, removeFromEndedActivity, removeItemFacilitator, removeFromStudyItem, setActivityDates, setEndedActivityCurrent, setItemFacilitator, setStudyItemDates,
  addActivityPerson, cancelActivityChange, completeStudyItem, correctCompletedItem, createActivity, deleteActivity, dismissActivityChange, getActivity,
  getActivityList, getStudyItems, getUnlinkedActivities, linkActivity, removeActivityPerson, deletePersonFromActivity, suspendActivity, unlinkActivity,
} from './activities';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const sent = () => {
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  return { q: (body.query as string).replace(/\s+/g, ' '), vars: body.variables };
};

const roster = '{ people { individualId firstName familyName coFacilitator completed current archivedAt inSrp possibleMatch canRemove canMarkCurrent canDelete } others outsideRegion total }';

describe('getActivityList', () => {
  test("reads the group's neighbourhoods and its activities, with includeChildren as given", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { group: { nuclei: [{ id: 'n1', name: 'Maple Court' }], activityList: [{ id: 'a1' }] } } } }));
    expect(await getActivityList('Maple Court', true)).toEqual({ nuclei: [{ id: 'n1', name: 'Maple Court' }], activities: [{ id: 'a1' }], pendingCreates: [], createAllowed: false, peopleNotInSrpAllowed: false });
    const { q, vars } = sent();
    expect(vars).toEqual({ name: 'Maple Court', includeChildren: true });
    expect(q).toContain('group(includeChildren: $includeChildren) { nuclei { id name } activityList {');
    expect(q).toContain(`facilitators ${roster}`);
    expect(q).toContain('currentStudyItem { name shortName title startDate endDate startDatePrecision endDatePrecision completed completedCount');
  });

  test('is null for a nucleus that is not there', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    expect(await getActivityList('Gone', false)).toBeNull();
  });
});

describe('getActivity', () => {
  test('asks for one activity with its history; null when not visible', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { activity: null } }));
    expect(await getActivity('a1')).toBeNull();
    const { q, vars } = sent();
    expect(vars).toEqual({ id: 'a1' });
    expect(q).toContain('activity(id: $id) {');
    expect(q).toContain('localityName rostersReadAt linkedHere');
    expect(q).toContain('completedStudyItems { name shortName title');
    // SRP's whole comment for the page's bottom (#263), and its tags; not the leftover text on its own.
    expect(q).toContain('commentTags comments ');
    expect(q).not.toContain('commentText');
  });
});

describe('admin linking', () => {
  test('lists the unlinked activities of a cluster', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { unlinkedActivities: [{ id: 'a9' }] } }));
    expect(await getUnlinkedActivities('c1')).toEqual([{ id: 'a9' }]);
    const { q, vars } = sent();
    expect(vars).toEqual({ clusterId: 'c1' });
    expect(q).toContain('unlinkedActivities(clusterId: $clusterId) {');
  });

  test('links and unlinks, returning the activity', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { linkActivity: { id: 'a9', nucleusId: 'n1' } } }));
    expect(await linkActivity('a9', 'n1')).toEqual({ id: 'a9', nucleusId: 'n1' });
    expect(sent().vars).toEqual({ activityId: 'a9', nucleusId: 'n1' });
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { unlinkActivity: { id: 'a9', nucleusId: null } } }));
    expect(await unlinkActivity('a9')).toEqual({ id: 'a9', nucleusId: null });
    expect(sent().vars).toEqual({ activityId: 'a9' });
  });
});

describe('guided changes (#259)', () => {
  const change = { id: 'c1', activityId: 'a1', kind: 'ADD_PERSON', summary: 's', status: 'PENDING', code: null, message: null, requestedAt: 't' };
  const lastCall = () => sent();

  test('the roster reads who is current, and an activity its open changes', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { activity: null } }));
    await getActivity('a1');
    const { q } = lastCall();
    expect(q).toContain('people { individualId firstName familyName coFacilitator completed current archivedAt inSrp possibleMatch canRemove canMarkCurrent canDelete }');
    expect(q).toContain('pendingChanges { id activityId kind summary status code message requestedAt people { individualId name role completed continues addedBefore current coFacilitator leaves } endDate item { name startDate } next { name startDate } startDate activityType nucleusId items { name startDate completed } }');
    expect(q).toContain('changeKinds');
    expect(q).toContain('canAddPeopleNotInSrp');
  });

  test('study items of one kind, in order', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { studyItems: [{ name: 'Grade 1' }] } }));
    expect(await getStudyItems('cc')).toEqual([{ name: 'Grade 1' }]);
    const { q, vars } = lastCall();
    expect(vars).toEqual({ activityType: 'cc' });
    expect(q).toContain('studyItems(activityType: $activityType) { name shortName title sequence }');
  });

  test('add and remove a person, with a role', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { addActivityPerson: change } }));
    expect(await addActivityPerson('a1', 'i1', 'PARTICIPANT')).toEqual(change);
    expect(lastCall().vars).toEqual({ activityId: 'a1', individualId: 'i1', role: 'PARTICIPANT' });
    expect(lastCall().q).toContain('$role: ActivityRole!');
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { removeActivityPerson: change } }));
    await removeActivityPerson('a1', 'i1', 'FACILITATOR');
    expect(lastCall().vars).toEqual({ activityId: 'a1', individualId: 'i1', role: 'FACILITATOR' });
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { deletePersonFromActivity: change } }));
    expect(await deletePersonFromActivity('a1', 'i1', 'PARTICIPANT')).toEqual(change);
    expect(lastCall().vars).toEqual({ activityId: 'a1', individualId: 'i1', role: 'PARTICIPANT' });
    expect(lastCall().q).toContain('deletePersonFromActivity(activityId: $activityId, individualId: $individualId, role: $role)');
  });

  test('complete an item, then the next one or the end', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { completeStudyItem: change } }));
    const input = {
      endDate: '2026-12-03', marks: [{ individualId: 'i1', completed: false }], addedBefore: [{ individualId: 'i9', role: 'PARTICIPANT' as const }],
      next: { studyItem: 'Grade 2', startDate: '2026-12-04', continuing: ['i2'] },
    };
    await completeStudyItem('a1', input);
    const { q, vars } = lastCall();
    expect(vars).toEqual({ activityId: 'a1', ...input });
    expect(q).toContain('$marks: [ActivityMarkInput!]!');
    expect(q).toContain('$addedBefore: [ActivityPersonInput!]!');
    expect(q).toContain('$next: NextStudyItemInput');
    expect(q).toContain('$endDate: Date!');
  });

  test('suspend, create, correct, cancel and dismiss', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { suspendActivity: change } }));
    await suspendActivity('a1', '2026-12-03');
    expect(lastCall().vars).toEqual({ activityId: 'a1', endDate: '2026-12-03' });
    expect(lastCall().q).toContain('$endDate: Date!');
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { createActivity: change } }));
    const created = { activityType: 'cc' as const, nucleusId: 'n1', startDate: '2026-12-04', studyItem: 'Grade 1', facilitators: ['i1'], participants: ['i2'] };
    await createActivity(created);
    expect(lastCall().vars).toEqual({ ...created, placeId: null });
    expect(lastCall().q).toContain('$activityType: String!');
    expect(lastCall().q).toContain('$startDate: Date!');
    // At a locality in no nucleus (#538; cluster-notebook #564): exactly one of the two.
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { createActivity: change } }));
    await createActivity({ ...created, nucleusId: undefined, placeId: 'l1' });
    expect(lastCall().vars).toEqual({ ...created, nucleusId: null, placeId: 'l1' });
    expect(lastCall().q).toContain('$nucleusId: String, $placeId: String');
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { correctCompletedItem: change } }));
    await correctCompletedItem({ activityId: 'a1', studyItem: 'Grade 1', itemStartDate: '2025-09-07', individualId: 'i1', completed: false });
    expect(lastCall().vars).toEqual({ activityId: 'a1', studyItem: 'Grade 1', itemStartDate: '2025-09-07', individualId: 'i1', completed: false });
    expect(lastCall().q).toContain('$completed: Boolean!');
    expect(lastCall().q).toContain('$itemStartDate: Date!');
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { cancelActivityChange: change } }));
    await cancelActivityChange('c1');
    expect(lastCall().vars).toEqual({ changeId: 'c1' });
    expect(lastCall().q).toContain('cancelActivityChange(changeId: $changeId)');
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { dismissActivityChange: change } }));
    await dismissActivityChange('c1');
    expect(lastCall().q).toContain('dismissActivityChange(changeId: $changeId)');
  });

  // #637 (cluster-notebook #763): delete an activity, and whether this caller may, with what goes with it.
  // #647 (cluster-notebook #767, #770): a finished activity's roster and Current, an activity's dates, a completed
  // item's dates and facilitators; and what a waiting one carries.
  test('the finished-activity changes, as cluster-notebook takes them', async () => {
    const call = async (name: string, run: () => Promise<unknown>) => {
      vi.clearAllMocks();
      mockFetch.mockResolvedValue(jsonResponse({ data: { [name]: change } }));
      expect(await run()).toEqual(change);
      return lastCall();
    };
    let c = await call('addToEndedActivity', () => addToEndedActivity({ activityId: 'a1', individualId: 'i1', role: 'PARTICIPANT', coFacilitator: false, items: [{ studyItem: 'Grade 1', itemStart: null, completed: true }], completed: null }));
    expect(c.vars).toEqual({ activityId: 'a1', individualId: 'i1', role: 'PARTICIPANT', coFacilitator: false, items: [{ studyItem: 'Grade 1', itemStart: null, completed: true }], completed: null });
    expect(c.q).toContain('$coFacilitator: Boolean!, $items: [EndedItemInput!], $completed: Boolean');
    c = await call('removeFromEndedActivity', () => removeFromEndedActivity('a1', 'i1', 'FACILITATOR'));
    expect(c.vars).toEqual({ activityId: 'a1', individualId: 'i1', role: 'FACILITATOR' });
    c = await call('setEndedActivityCurrent', () => setEndedActivityCurrent('a1', 'i1', 'FACILITATOR', false));
    expect(c.vars).toEqual({ activityId: 'a1', individualId: 'i1', role: 'FACILITATOR', current: false });
    c = await call('setActivityDates', () => setActivityDates('a1', '2026-01-05', null));
    expect(c.vars).toEqual({ activityId: 'a1', startDate: '2026-01-05', endDate: null });
    expect(c.q).toContain('$startDate: Date, $endDate: Date');
    c = await call('setStudyItemDates', () => setStudyItemDates({ activityId: 'a1', studyItem: 'Grade 1', itemStart: '2025-09-07', startDate: '2025-09-01', endDate: '2026-05-30' }));
    expect(c.vars).toEqual({ activityId: 'a1', studyItem: 'Grade 1', itemStart: '2025-09-07', startDate: '2025-09-01', endDate: '2026-05-30' });
    expect(c.q).toContain('$startDate: Date!, $endDate: Date!, $itemStart: Date');
    c = await call('setItemFacilitator', () => setItemFacilitator({ activityId: 'a1', studyItem: 'Book 1', itemStart: null, individualId: 'i2', coFacilitator: true }));
    expect(c.vars).toEqual({ activityId: 'a1', studyItem: 'Book 1', itemStart: null, individualId: 'i2', coFacilitator: true });
    c = await call('removeItemFacilitator', () => removeItemFacilitator({ activityId: 'a1', studyItem: 'Book 1', itemStart: null, individualId: 'i2' }));
    expect(c.vars).toEqual({ activityId: 'a1', studyItem: 'Book 1', itemStart: null, individualId: 'i2' });
    // The bin under a completed item (cluster-notebook #801).
    c = await call('removeFromStudyItem', () => removeFromStudyItem({ activityId: 'a1', studyItem: 'Grade 1', itemStart: '2025-09-07', individualId: 'i3', role: 'PARTICIPANT' }));
    expect(c.vars).toEqual({ activityId: 'a1', studyItem: 'Grade 1', itemStart: '2025-09-07', individualId: 'i3', role: 'PARTICIPANT' });
    expect(c.q).toContain('removeFromStudyItem(activityId: $activityId, studyItem: $studyItem, individualId: $individualId, role: $role, itemStart: $itemStart)');
    expect(c.q).toContain('people { individualId name role completed continues addedBefore current coFacilitator leaves }');
    expect(c.q).toContain('items { name startDate completed }');
  });

  test('deleteActivity, and an activity reads canDelete and deleteImpact', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { deleteActivity: change } }));
    expect(await deleteActivity('a1')).toEqual(change);
    expect(lastCall().vars).toEqual({ activityId: 'a1' });
    expect(lastCall().q).toContain('deleteActivity(activityId: $activityId)');
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { activity: null } }));
    await getActivity('a1').catch(() => null);
    expect(lastCall().q).toContain('canDelete deleteImpact { gatherings gatheringNotes tutorNotes }');
  });

  test('a group lists its queued creates, and whether this caller may create one here', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { activityCreateAllowed: true, activityPeopleNotInSrpAllowed: true, group: { nuclei: [], activityList: [], pendingActivityCreates: [change] } } } }));
    const list = await getActivityList('Maple Court', false);
    expect(list?.pendingCreates).toEqual([change]);
    expect(list?.createAllowed).toBe(true);
    expect(list?.peopleNotInSrpAllowed).toBe(true);
    expect(lastCall().q).toContain('pendingActivityCreates {');
    expect(lastCall().q).toContain('nucleus(name: $name) { activityCreateAllowed activityPeopleNotInSrpAllowed group(');
  });
});
