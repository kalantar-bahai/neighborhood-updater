import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })) }));

import { foldWaiting, getActivitySummaries, updateActivitySummary } from './nuclei';
import { getNucleusGroup } from './group';
import { getPlaceCounts } from './places';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('fetch', mockFetch); });
const query = () => JSON.parse(mockFetch.mock.calls[0][1].body as string).query as string;

// #563, agreed with cluster-notebook 2026-12-23 (their #612): `waiting` already follows the overrides, so count + waiting.
describe('foldWaiting (#563)', () => {
  test('adds what waits for SRP to the count, and says it waits', () => {
    expect(foldWaiting({ number: 2, participants: 9, participantsFof: 3, waiting: { number: 1, participants: 4 } }))
      .toEqual({ number: 3, participants: 13, participantsFof: 3, waiting: true });
  });
  test('a figure not recorded becomes what waits', () => {
    expect(foldWaiting({ number: null, participants: null, participantsFof: null, waiting: { number: 1, participants: 0 } }))
      .toEqual({ number: 1, participants: 0, participantsFof: null, waiting: true });
  });
  test('nothing waiting leaves the figures as they are, nulls kept', () => {
    expect(foldWaiting({ number: null, participants: 5, participantsFof: null, waiting: null }))
      .toEqual({ number: null, participants: 5, participantsFof: null, waiting: false });
  });
});

describe('the reads ask for waiting and count it', () => {
  test("a nucleus's summaries, including one that is there only because a create waits", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: {
      devotionalGathering: null, childrensClasses: null, juniorYouthGroups: null,
      studyCircles: { number: null, participants: null, participantsFof: null, isOverridden: false, facilitators: null, facilitatorNames: null, waiting: { number: 1, participants: 4 } },
    } } }));
    const s = await getActivitySummaries('Alpha');
    expect(query()).toContain('waiting { number participants }');
    expect(s?.studyCircles).toMatchObject({ number: 1, participants: 4, waiting: true });
    expect(s?.devotionalGathering).toBeNull();
  });

  test("a save's answer too", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { updateActivitySummary: {
      devotionalGathering: null, childrensClasses: null, juniorYouthGroups: null,
      studyCircles: { number: 2, participants: 9, participantsFof: null, isOverridden: false, facilitators: null, facilitatorNames: null, waiting: { number: 1, participants: 4 } },
    } } }));
    const s = await updateActivitySummary('Alpha', 'STUDY_CIRCLE', { participantsFof: null });
    expect(query()).toContain('waiting { number participants }');
    expect(s?.studyCircles).toMatchObject({ number: 3, participants: 13, waiting: true });
  });

  test("a group's totals and each nucleus's row", async () => {
    const none = { number: null, participants: null, participantsFof: null, waiting: null };
    const sc = { number: 2, participants: 9, participantsFof: 1, waiting: { number: 1, participants: 4 } };
    const kinds = { devotionalGathering: none, childrensClasses: none, juniorYouthGroups: none, studyCircles: sc };
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { group: { childCount: 1, nuclei: [],
      activities: { nucleiCounted: 2, ...kinds, byNucleus: [{ nucleus: { id: 'n1', name: 'Maple Court' }, ...kinds }] } } } } }));
    const g = await getNucleusGroup('Maple Court', true, { counts: true });
    expect(query()).toContain('studyCircles { number participants participantsFof waiting { number participants } }');
    expect(g?.activities?.studyCircles).toEqual({ number: 3, participants: 13, participantsFof: 1, waiting: true });
    expect(g?.activities?.byNucleus[0].studyCircles).toEqual({ number: 3, participants: 13, participantsFof: 1, waiting: true });
    expect(g?.activities?.devotionalGathering.waiting).toBe(false);
    expect(g?.activities?.nucleiCounted).toBe(2);
  });

  test("a place's totals on both sides", async () => {
    const none = { number: null, participants: null, participantsFof: null, waiting: null };
    const side = (w: { number: number; participants: number } | null) => ({ devotionalGathering: none, childrensClasses: none, juniorYouthGroups: none,
      studyCircles: { number: 5, participants: 20, participantsFof: 2, waiting: w } });
    mockFetch.mockResolvedValue(jsonResponse({ data: { place: { counts: [], feastAverage: null, holyDayAverage: null, everyone: side({ number: 2, participants: 3 }), notInNucleus: side(null) } } }));
    const p = await getPlaceCounts('p1');
    expect(query()).toContain('waiting { number participants }');
    expect(p?.everyone?.studyCircles).toEqual({ number: 7, participants: 23, participantsFof: 2, waiting: true });
    expect(p?.notInNucleus?.studyCircles).toEqual({ number: 5, participants: 20, participantsFof: 2, waiting: false });
  });
});

describe("the nucleus's grid row (#563)", () => {
  test('a waiting summary becomes a waiting row, its figures as given', async () => {
    const { activitiesFromClusterNotebook } = await import('../data');
    const a = activitiesFromClusterNotebook({ devotionalGathering: null, childrensClasses: null, juniorYouthGroups: null,
      studyCircles: { number: 3, participants: 13, participantsFof: null, isOverridden: false, facilitators: null, facilitatorNames: null, waiting: true } });
    expect(a.scs).toEqual({ act: '3', part: '13', fof: '', isOverridden: false, waiting: true });
    expect(a.ccs).toEqual({ act: '', part: '', fof: '', isOverridden: false, waiting: false });
  });
});
