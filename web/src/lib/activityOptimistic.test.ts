import { describe, expect, test } from 'vitest';
import type { Activity, ActivityStudyItem, Roster } from './clusterNotebook/activities';
import { applyChange, shownActivity } from './activityOptimistic';

const roster = (names: [string | null, string][], others = 0): Roster => ({
  people: names.map(([id, n]) => {
    const [firstName, ...rest] = n.split(' ');
    return { individualId: id, firstName, familyName: rest.join(' ') || null, coFacilitator: null, completed: null, current: true };
  }),
  others, outsideRegion: 0, total: names.length + others,
});
const item = (name: string, participants: Roster, over: Partial<ActivityStudyItem> = {}): ActivityStudyItem => ({
  name, shortName: null, title: null, startDate: '2026-09-08', endDate: null, completed: false, completedCount: 0,
  facilitators: roster([['t1', 'Ada Example']]), participants, ...over,
});
const kids = roster([['c', 'Cara Example'], ['f', 'Fern Example'], [null, 'Ivy Example']], 1);
const act: Activity = {
  id: 'a1', activityType: 'cc', title: 'Grade 2, Chapel Hill', startDate: '2025-09-07', endDate: null, completed: false,
  nucleusId: 'n', placeName: 'Maple Court', localityName: 'Chapel Hill', linkedHere: false, commentTags: [], comments: null,
  srpParticipants: 4, facilitators: roster([['t1', 'Ada Example']]), participants: kids,
  currentStudyItem: item('Grade 2', kids), completedStudyItems: [], pendingChanges: [], changeKinds: [], canAddPeopleNotInSrp: false,
};
const names = (r: Roster) => r.people.map(p => [p.firstName, p.familyName].filter(Boolean).join(' '));

describe('applyChange', () => {
  test('add and remove a person: the roster and its count', () => {
    const added = applyChange(act, { action: 'add', individualId: 'z', role: 'PARTICIPANT' }, 'Zed Newcomer');
    expect(names(added.participants)).toEqual(['Cara Example', 'Fern Example', 'Ivy Example', 'Zed Newcomer']);
    expect(added.participants.total).toBe(5);
    const removed = applyChange(act, { action: 'remove', individualId: 't1', role: 'FACILITATOR' });
    expect(removed.facilitators.people).toEqual([]);
    expect(removed.facilitators.total).toBe(0);
  });

  test('complete, then the next grade with who continues', () => {
    const done = applyChange(act, {
      action: 'complete', endDate: '2026-12-03', addedBefore: [],
      marks: [{ individualId: 'c', completed: true }, { individualId: 'f', completed: false }],
      next: { studyItem: 'Grade 2', startDate: '2026-12-04', continuing: ['c', 't1'] },
    });
    expect(done.completedStudyItems[0]).toEqual(expect.objectContaining({ name: 'Grade 2', endDate: '2026-12-03', completed: true, completedCount: 3 }));
    expect(done.completedStudyItems[0].participants.people.map(p => p.completed)).toEqual([true, false, true]);
    expect(done.currentStudyItem).toEqual(expect.objectContaining({ name: 'Grade 2', startDate: '2026-12-04' }));
    // Those ticked to continue, plus people SRP holds only by name and people the user can't see.
    expect(names(done.participants)).toEqual(['Cara Example', 'Ivy Example']);
    expect(done.participants.total).toBe(3);
    expect(names(done.facilitators)).toEqual(['Ada Example']);
    expect(done.completed).toBe(false);
  });

  test('complete with no next grade, or suspend: the activity ends', () => {
    const ended = applyChange(act, { action: 'complete', endDate: '2026-12-03', marks: [], addedBefore: [], next: null });
    expect(ended).toEqual(expect.objectContaining({ completed: true, endDate: '2026-12-03', currentStudyItem: null }));
    const suspended = applyChange(act, { action: 'suspend', endDate: '2026-12-03' });
    expect(suspended).toEqual(expect.objectContaining({ completed: true, endDate: '2026-12-03', currentStudyItem: null }));
    expect(suspended.completedStudyItems[0].completedCount).toBe(0);
  });

  test("correct a completed grade's mark, or add someone to it", () => {
    const withHistory = { ...act, completedStudyItems: [item('Grade 1', roster([['c', 'Cara Example']]), { startDate: '2025-09-07', completed: true })] };
    withHistory.completedStudyItems[0].participants.people[0].completed = true;
    const fixed = applyChange(withHistory, { action: 'correct', studyItem: 'Grade 1', itemStartDate: '2025-09-07', individualId: 'c', completed: false });
    expect(fixed.completedStudyItems[0].participants.people[0].completed).toBe(false);
    const added = applyChange(withHistory, { action: 'correct', studyItem: 'Grade 1', itemStartDate: '2025-09-07', individualId: 'z', completed: true }, 'Zed Newcomer');
    expect(names(added.completedStudyItems[0].participants)).toEqual(['Cara Example', 'Zed Newcomer']);
  });
});

describe('shownActivity', () => {
  const change = (id: string, status: string) => ({ id, activityId: 'a1', kind: 'ADD_PERSON' as const, summary: '', status: status as never, code: null, message: null, requestedAt: '' });
  const applied = { c1: (a: Activity) => applyChange(a, { action: 'add', individualId: 'z', role: 'PARTICIPANT' }, 'Zed Newcomer') };

  test('a change shows while it waits for SRP', () => {
    expect(shownActivity({ ...act, pendingChanges: [change('c1', 'PENDING')] }, applied).participants.total).toBe(5);
    expect(shownActivity({ ...act, pendingChanges: [change('c1', 'SENDING')] }, applied).participants.total).toBe(5);
  });

  test('once SRP has it the re-read stands; refused or failed, the page is as before', () => {
    expect(shownActivity(act, applied).participants.total).toBe(4);
    expect(shownActivity({ ...act, pendingChanges: [change('c1', 'REFUSED')] }, applied).participants.total).toBe(4);
  });
});
