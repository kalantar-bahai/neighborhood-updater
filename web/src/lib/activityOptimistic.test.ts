import { describe, expect, test } from 'vitest';
import type { Activity, ActivityStudyItem, Roster } from './clusterNotebook/activities';
import { applyChange, cancellableAdd, pendingCreateLine, shownActivity } from './activityOptimistic';
import type { ActivityChange } from './clusterNotebook/activities';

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
  id: 'a1', activityType: 'cc', title: 'Grade 2, Locality B', startDate: '2025-09-07', endDate: null, completed: false,
  nucleusId: 'n', placeName: 'Maple Court', localityName: 'Locality B', rostersReadAt: null, linkedHere: false, commentTags: [], comments: null,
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

const sent = (over: Partial<ActivityChange>): ActivityChange => ({
  id: 'c1', activityId: 'a1', kind: 'ADD_PERSON', summary: '', status: 'PENDING', code: null, message: null, requestedAt: '2026-12-03T10:00:00Z',
  people: [], endDate: null, item: null, next: null, startDate: null, activityType: null, nucleusId: null, ...over,
});
const p = (individualId: string | null, name: string | null, over: object = {}) =>
  ({ individualId, name, role: 'PARTICIPANT' as const, completed: null, continues: null, addedBefore: null, ...over });

describe("shownActivity: the server's waiting changes drawn on the activity (#274)", () => {
  test('add and remove, while PENDING or SENDING', () => {
    const added = shownActivity({ ...act, pendingChanges: [sent({ people: [p('z', 'Zed Newcomer')] })] });
    expect(names(added.participants)).toContain('Zed Newcomer');
    const removing = shownActivity({ ...act, pendingChanges: [sent({ kind: 'REMOVE_PERSON', status: 'SENDING', people: [p('t1', 'Ada Example', { role: 'FACILITATOR' })] })] });
    expect(removing.facilitators.people).toEqual([]);
  });

  test("done, refused or failed: the server's data stands", () => {
    for (const status of ['DONE', 'REFUSED', 'FAILED'] as const) {
      expect(shownActivity({ ...act, pendingChanges: [sent({ status, people: [p('z', 'Zed Newcomer')] })] }).participants.total).toBe(4);
    }
  });

  test('a completion: marks, who continues (teachers too, by id), and the next grade', () => {
    const shown = shownActivity({ ...act, pendingChanges: [sent({
      kind: 'COMPLETE', endDate: '2026-12-03', next: { name: 'Grade 3', startDate: '2026-12-04' },
      people: [p('c', 'Cara Example', { completed: true, continues: true }), p('f', 'Fern Example', { completed: false }), p('t1', 'Ada Example', { role: null, continues: true })],
    })] });
    expect(shown.currentStudyItem).toEqual(expect.objectContaining({ name: 'Grade 3', startDate: '2026-12-04' }));
    expect(shown.completedStudyItems[0].participants.people.map(x => x.completed)).toEqual([true, false, true]);
    expect(names(shown.participants)).toEqual(['Cara Example', 'Ivy Example']);
    expect(names(shown.facilitators)).toEqual(['Ada Example']);
  });

  test('a completion that ends it, and a suspension', () => {
    expect(shownActivity({ ...act, pendingChanges: [sent({ kind: 'COMPLETE', endDate: '2026-12-03' })] }).completed).toBe(true);
    expect(shownActivity({ ...act, pendingChanges: [sent({ kind: 'SUSPEND', endDate: '2026-12-03' })] }).currentStudyItem).toBeNull();
  });

  test('a correction: a mark, someone added, or someone taken off', () => {
    const withHistory = { ...act, completedStudyItems: [item('Grade 1', roster([['c', 'Cara Example']]), { startDate: '2025-09-07', completed: true })] };
    const corr = (person: object) => shownActivity({ ...withHistory, pendingChanges: [sent({ kind: 'CORRECT', item: { name: 'Grade 1', startDate: '2025-09-07' }, people: [person as never] })] });
    expect(corr(p('c', 'Cara Example', { completed: false })).completedStudyItems[0].participants.people[0].completed).toBe(false);
    expect(names(corr(p('z', 'Zed Newcomer', { completed: true })).completedStudyItems[0].participants)).toEqual(['Cara Example', 'Zed Newcomer']);
    expect(corr(p('c', 'Cara Example', { completed: null })).completedStudyItems[0].participants.people).toEqual([]);
  });

  test('in the order they were asked for', () => {
    const shown = shownActivity({ ...act, pendingChanges: [
      sent({ id: 'c2', kind: 'REMOVE_PERSON', requestedAt: '2026-12-03T11:00:00Z', people: [p('z', 'Zed Newcomer')] }),
      sent({ id: 'c1', requestedAt: '2026-12-03T10:00:00Z', people: [p('z', 'Zed Newcomer')] }),
    ] });
    expect(names(shown.participants)).not.toContain('Zed Newcomer');
  });
});

describe('a waiting add can be taken back while it is PENDING (#635)', () => {
  test('drawn with canRemove while PENDING, without it once SENDING', () => {
    const pending = shownActivity({ ...act, pendingChanges: [sent({ people: [p('z', 'Zed Newcomer')] })] });
    expect(pending.participants.people.find(x => x.individualId === 'z')?.canRemove).toBe(true);
    const sending = shownActivity({ ...act, pendingChanges: [sent({ status: 'SENDING', people: [p('z', 'Zed Newcomer')] })] });
    expect(sending.participants.people.find(x => x.individualId === 'z')?.canRemove).toBe(false);
  });

  test("a teacher's waiting add too, on the teachers' roster", () => {
    const shown = shownActivity({ ...act, pendingChanges: [sent({ people: [p('y', 'Yan Newcomer', { role: 'FACILITATOR' })] })] });
    expect(shown.facilitators.people.find(x => x.individualId === 'y')?.canRemove).toBe(true);
  });

  test('cancellableAdd: the PENDING add of that person in that role, else null', () => {
    const a = { ...act, pendingChanges: [
      sent({ id: 'c1', people: [p('z', 'Zed Newcomer')] }),
      sent({ id: 'c2', status: 'SENDING', people: [p('y', 'Yan Newcomer')] }),
      sent({ id: 'c3', kind: 'REMOVE_PERSON', people: [p('c', 'Cara Example')] }),
    ] };
    expect(cancellableAdd(a, 'z', 'PARTICIPANT')).toBe('c1');
    expect(cancellableAdd(a, 'z', 'FACILITATOR')).toBeNull();
    expect(cancellableAdd(a, 'y', 'PARTICIPANT')).toBeNull();
    expect(cancellableAdd(a, 'c', 'PARTICIPANT')).toBeNull();
    expect(cancellableAdd(a, 't1', 'FACILITATOR')).toBeNull();
  });
});

describe('pendingCreateLine', () => {
  test("a new activity's list line: what it studies, since when, how many, the teachers", () => {
    expect(pendingCreateLine(sent({
      kind: 'CREATE', activityId: null, item: { name: 'Grade 1', startDate: null }, startDate: '2026-12-04',
      people: [p('t1', 'Ada Example', { role: 'FACILITATOR' }), p('c', 'Cara Example'), p('d', 'Dev Example')],
    }))).toBe('Grade 1 · since Dec 4, 2026 · 2 participants · Ada');
  });
});
