import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })) }));

import { foldOffSrp, getActivitySummaries, type ActivitySummary } from './nuclei';
import { getNucleusGroup } from './group';
import { getPlaceCounts } from './places';
import { getActivity } from './activities';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('fetch', mockFetch); });
const query = () => JSON.parse(mockFetch.mock.calls[0][1].body as string).query as string;

// #568, agreed with cluster-notebook 2026-12-24 (their #616 part 2): people kept on open activities here only, never
// inside SRP's figures. Already 0 where a value is typed, so figure + notInSrp as given.
describe('foldOffSrp: people kept here only (#568)', () => {
  test('adds them to participants, and says the figure is off SRP', () => {
    expect(foldOffSrp({ number: 2, participants: 9, participantsFof: 3, waiting: null, notInSrp: { participants: 2, facilitators: 1 } }))
      .toEqual({ number: 2, participants: 11, participantsFof: 3, offSrp: true });
  });
  test('with a waiting activity too, both are added', () => {
    expect(foldOffSrp({ number: 2, participants: 9, participantsFof: 3, waiting: { number: 1, participants: 4 }, notInSrp: { participants: 2, facilitators: 0 } }))
      .toEqual({ number: 3, participants: 15, participantsFof: 3, offSrp: true });
  });
  test('participants not recorded become those kept here', () => {
    expect(foldOffSrp({ number: 1, participants: null, participantsFof: null, notInSrp: { participants: 3, facilitators: 0 } }))
      .toEqual({ number: 1, participants: 3, participantsFof: null, offSrp: true });
  });
  test("a summary's facilitators get theirs", () => {
    expect(foldOffSrp<ActivitySummary>({ number: 1, participants: 4, participantsFof: null, isOverridden: false, facilitators: 1, facilitatorNames: null, notInSrp: { participants: 0, facilitators: 1 } }))
      .toMatchObject({ participants: 4, facilitators: 2 });
  });
  test('only facilitators kept here: no figure shown changes, so not amber', () => {
    expect(foldOffSrp({ number: 1, participants: 4, participantsFof: null, notInSrp: { participants: 0, facilitators: 1 } }).offSrp).toBe(false);
  });
});

describe('the reads ask for notInSrp', () => {
  const none = { number: null, participants: null, participantsFof: null, waiting: null, notInSrp: null };
  test("a nucleus's summaries", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: {
      devotionalGathering: null, childrensClasses: { number: 1, participants: 5, participantsFof: null, isOverridden: false, facilitators: 1, facilitatorNames: null, waiting: null, notInSrp: { participants: 2, facilitators: 0 } },
      juniorYouthGroups: null, studyCircles: null,
    } } }));
    const s = await getActivitySummaries('Alpha');
    expect(query()).toContain('notInSrp { participants facilitators }');
    expect(s?.childrensClasses).toMatchObject({ number: 1, participants: 7, offSrp: true });
  });
  test("a group's totals and rows", async () => {
    const cc = { number: 1, participants: 5, participantsFof: null, waiting: null, notInSrp: { participants: 2, facilitators: 1 } };
    const kinds = { devotionalGathering: none, childrensClasses: cc, juniorYouthGroups: none, studyCircles: none };
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { group: { childCount: 1, nuclei: [],
      activities: { nucleiCounted: 2, ...kinds, byNucleus: [{ nucleus: { id: 'n1', name: 'Maple Court' }, ...kinds }] } } } } }));
    const g = await getNucleusGroup('Maple Court', true, { counts: true });
    expect(query()).toContain('childrensClasses { number participants participantsFof waiting { number participants } notInSrp { participants facilitators } }');
    expect(g?.activities?.childrensClasses).toEqual({ number: 1, participants: 7, participantsFof: null, offSrp: true });
    expect(g?.activities?.byNucleus[0].childrensClasses).toEqual({ number: 1, participants: 7, participantsFof: null, offSrp: true });
  });
  test("a place's totals", async () => {
    const side = { devotionalGathering: none, childrensClasses: { number: 1, participants: 5, participantsFof: null, waiting: null, notInSrp: { participants: 1, facilitators: 0 } }, juniorYouthGroups: none, studyCircles: none };
    mockFetch.mockResolvedValue(jsonResponse({ data: { place: { counts: [], feastAverage: null, holyDayAverage: null, everyone: side, notInNucleus: side } } }));
    const p = await getPlaceCounts('p1');
    expect(p?.everyone?.childrensClasses).toEqual({ number: 1, participants: 6, participantsFof: null, offSrp: true });
  });
  test("an activity's roster asks whether each entry may be someone SRP lists", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { activity: null } }));
    await getActivity('a1');
    expect(query()).toContain('archivedAt inSrp possibleMatch canRemove canMarkCurrent canDelete }');
  });
});
