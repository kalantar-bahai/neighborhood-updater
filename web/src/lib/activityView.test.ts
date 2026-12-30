import { describe, expect, test } from 'vitest';
import type { Activity, ActivityChange, ActivityChangeKind, ActivityStudyItem, Roster } from './clusterNotebook/activities';
import {
  boxWaits, dateRange, deleteOffered, endedConfirm, groupByNucleus, pageEdits, itemLabel, participantsHeading,
  splitRunning, studyingText, summaryLine, teacherNames,
} from './activityView';

const roster = (names: string[], others = 0, outsideRegion = 0): Roster => ({
  people: names.map((n, i) => {
    const [firstName, ...rest] = n.split(' ');
    return { individualId: `p${i}`, firstName, familyName: rest.join(' ') || null, coFacilitator: null, completed: null, current: true };
  }),
  others, outsideRegion, total: names.length + others + outsideRegion,
});

const item = (over: Partial<ActivityStudyItem> = {}): ActivityStudyItem => ({
  name: 'Grade 2', shortName: null, title: null, startDate: '2026-09-08', endDate: null, completed: false,
  completedCount: 0, facilitators: roster([]), participants: roster([]), ...over,
});

const cls: Activity = {
  id: 'a1', activityType: 'cc', title: 'Grade 2, Locality B', startDate: '2025-09-07', endDate: null, completed: false,
  nucleusId: 'n-maple', placeName: 'Maple Court', localityName: 'Locality B', rostersReadAt: null, linkedHere: false,
  commentTags: ['Spanish', 'Saturday'], comments: '#Spanish #Saturday Meets at the library.', srpParticipants: 6,
  facilitators: roster(['Ada Example', 'Ben Example']),
  participants: roster(['Cara Example', 'Dev Example', 'Eli Example', 'Fay Example'], 1),
  currentStudyItem: item(), completedStudyItems: [], pendingChanges: [], changeKinds: [], canAddPeopleNotInSrp: false, canDelete: false, deleteImpact: null,
};

describe('people', () => {
  test('teachers by first name, in order', () => {
    expect(teacherNames(roster(['Ada Example', 'Ben Example']))).toBe('Ada, Ben');
    expect(teacherNames(roster([]))).toBe('');
  });

  test("the participants heading counts everyone, and adds SRP's total only when it differs", () => {
    expect(participantsHeading(cls)).toBe('Participants (5; SRP has 6)');
    expect(participantsHeading({ ...cls, srpParticipants: 5 })).toBe('Participants (5)');
    expect(participantsHeading({ ...cls, srpParticipants: null })).toBe('Participants (5)');
  });
});

describe('study items', () => {
  // Confirmed with cluster-notebook 2026-12-03: name is what people recognise, title the long name, shortName SRP's code.
  test('the name, with the title after it when it differs; the code only when nothing else', () => {
    expect(itemLabel(item({ name: 'Book 1', shortName: 'B1', title: 'Reflections on the Life of the Spirit' }))).toBe('Book 1 · Reflections on the Life of the Spirit');
    expect(itemLabel(item({ name: 'Grade 2', shortName: 'G2', title: 'Grade 2' }))).toBe('Grade 2');
    expect(itemLabel(item({ name: null, shortName: 'B3 (G2)', title: null }))).toBe('B3 (G2)');
  });

  test('a class or group: what it studies now and since when', () => {
    expect(studyingText(cls)).toBe('Now studying Grade 2 since Sep 8, 2026');
    expect(studyingText({ ...cls, currentStudyItem: item({ startDate: null }) })).toBe('Now studying Grade 2');
  });

  test('a study circle: just the book', () => {
    expect(studyingText({ ...cls, activityType: 'sc', currentStudyItem: item({ name: 'Book 1' }) })).toBe('Studying Book 1');
  });

  test('nothing current', () => {
    expect(studyingText({ ...cls, currentStudyItem: null })).toBeNull();
  });

  test('date ranges', () => {
    expect(dateRange('2025-09-07', '2026-06-30')).toBe('Sep 7, 2025 – Jun 30, 2026');
    expect(dateRange('2025-09-07', null)).toBe('from Sep 7, 2025');
    expect(dateRange(null, null)).toBe('');
  });
});

describe('summaryLine', () => {
  test('title · since · participants · teachers', () => {
    expect(summaryLine(cls)).toBe('Grade 2, Locality B · since Sep 8, 2026 · 5 participants · Ada, Ben');
  });

  test('leaves out what is not known, and says 1 participant', () => {
    expect(summaryLine({ ...cls, currentStudyItem: null, facilitators: roster([]), participants: roster(['Cara Example']) }))
      .toBe('Grade 2, Locality B · 1 participant');
  });
});

describe('lists', () => {
  const finished = { ...cls, id: 'a2', completed: true };
  const annex = { ...cls, id: 'a3', nucleusId: 'n-annex', placeName: 'Maple Annex' };

  test('running and completed apart, keeping the order given', () => {
    const newer = { ...cls, id: 'a4' };
    expect(splitRunning([newer, finished, cls])).toEqual({ running: [newer, cls], completed: [finished] });
  });

  test('grouped by neighbourhood in the order given, skipping empty ones', () => {
    const order = [{ id: 'n-maple', name: 'Maple Court' }, { id: 'n-annex', name: 'Maple Annex' }, { id: 'n-cedar', name: 'Cedar Walk' }];
    expect(groupByNucleus([annex, cls, finished], order)).toEqual([
      { nucleusId: 'n-maple', name: 'Maple Court', running: [cls], completed: [finished] },
      { nucleusId: 'n-annex', name: 'Maple Annex', running: [annex], completed: [] },
    ]);
  });

  test('a neighbourhood not in the order goes last, by its place name, not lost', () => {
    expect(groupByNucleus([{ ...cls, nucleusId: 'n-x', placeName: 'Elsewhere' }], [{ id: 'n-maple', name: 'Maple Court' }]).map(g => g.name)).toEqual(['Elsewhere']);
  });
});



// #637: the Danger Zone shows when cluster-notebook says this caller may delete it, and not while its delete waits.
describe('deleteOffered', () => {
  const del = (status: string) => ({ id: 'd1', activityId: 'a1', kind: 'DELETE' as const, summary: 'Delete this class', status: status as never, code: null, message: null,
    requestedAt: 't', people: [], endDate: null, item: null, next: null, startDate: null, activityType: null, nucleusId: null });
  test('canDelete, and no delete waiting', () => {
    expect(deleteOffered({ ...cls, canDelete: true })).toBe(true);
    expect(deleteOffered(cls)).toBe(false);
    expect(deleteOffered({ ...cls, canDelete: true, pendingChanges: [del('PENDING')] })).toBe(false);
    expect(deleteOffered({ ...cls, canDelete: true, pendingChanges: [del('SENDING')] })).toBe(false);
    expect(deleteOffered({ ...cls, canDelete: true, pendingChanges: [del('REFUSED')] })).toBe(true);
  });
});

// #647: what the activity page offers, from changeKinds only (allowedActions for an open one, editActions once finished).
describe('pageEdits', () => {
  const all = ['ADD_PERSON', 'REMOVE_PERSON', 'COMPLETE', 'SUSPEND', 'CORRECT', 'ENDED_ADD', 'ENDED_REMOVE', 'ENDED_CURRENT', 'ACTIVITY_DATES', 'ITEM_DATES', 'ITEM_FACILITATOR'] as Activity['changeKinds'];
  test('an open activity: its roster as before, its start date, its completed items', () => {
    expect(pageEdits({ ...cls, currentStudyItem: item(), changeKinds: all })).toEqual({
      add: 'open', remove: 'open', current: false, dates: true, item: { correct: true, itemDates: true, itemFacilitator: true },
    });
  });
  test('a finished one: the finished roster, Current and dates', () => {
    expect(pageEdits({ ...cls, completed: true, changeKinds: all })).toEqual({
      add: 'ended', remove: 'ended', current: true, dates: true, item: { correct: true, itemDates: true, itemFacilitator: true },
    });
  });
  test('nothing given, nothing offered; Correct only for the kinds given', () => {
    expect(pageEdits({ ...cls, completed: true, changeKinds: [] })).toEqual({ add: null, remove: null, current: false, dates: false, item: null });
    expect(pageEdits({ ...cls, completed: true, changeKinds: ['ITEM_FACILITATOR'] }).item).toEqual({ correct: false, itemDates: false, itemFacilitator: true });
  });
});

// #649 (activity-ui #75): a finished roster's "−" asks first, except for someone whose add still waits (it is cancelled).
describe('endedConfirm', () => {
  const add = { id: 'c1', activityId: 'a1', kind: 'ENDED_ADD' as const, summary: '', status: 'PENDING' as const, code: null, message: null, requestedAt: '2026-12-30T10:00:00Z',
    people: [{ individualId: 'z', name: 'Zed Newcomer', role: 'PARTICIPANT' as const, completed: null, continues: null, addedBefore: null }],
    endDate: null, item: null, next: null, startDate: null, activityType: null, nucleusId: null };
  const ended = { ...cls, completed: true, pendingChanges: [add] };
  const who = (individualId: string) => ({ individualId, firstName: 'A', familyName: null, coFacilitator: null, completed: null, current: true });
  test('the one line for anyone, none for a waiting add', () => {
    expect(endedConfirm(ended, 'PARTICIPANT')(who('p0'))).toBe('Remove from this finished activity? Their completion goes too.');
    expect(endedConfirm(ended, 'PARTICIPANT')(who('z'))).toBeUndefined();
    expect(endedConfirm(ended, 'FACILITATOR')(who('z'))).toBe('Remove from this finished activity? Their completion goes too.');
    expect(endedConfirm({ ...ended, pendingChanges: [{ ...add, status: 'SENDING' as const }] }, 'PARTICIPANT')(who('z'))).toBeDefined();
  });
});

// #651 (coordinator's review of activity-ui #78): a box waits while a change for that person waits for SRP, so it can't
// send a second change SRP would refuse; only an open add can still be taken back by unticking (it cancels).
describe('boxWaits (#651)', () => {
  const waiting = (kind: ActivityChangeKind, status: ActivityChange['status'], individualId = 'p0'): ActivityChange => ({
    id: 'c1', activityId: 'a1', kind, summary: '', status, code: null, message: null, requestedAt: '2026-12-30T10:00:00Z',
    people: [{ individualId, name: 'Cara Example', role: 'PARTICIPANT' as const, completed: null, continues: null, addedBefore: null }],
    endDate: null, item: null, next: null, startDate: null, activityType: null, nucleusId: null,
  });
  test('nothing waiting: no', () => {
    expect(boxWaits(cls, 'p0')).toBe(false);
  });
  test("a finished circle's waiting add (PENDING or SENDING): its Completed box waits", () => {
    expect(boxWaits({ pendingChanges: [waiting('ENDED_ADD', 'PENDING')] }, 'p0')).toBe(true);
    expect(boxWaits({ pendingChanges: [waiting('ENDED_ADD', 'SENDING')] }, 'p0')).toBe(true);
  });
  test('an open add still PENDING: no, unticking cancels it; once SENDING, yes', () => {
    expect(boxWaits({ ...cls, pendingChanges: [waiting('ADD_PERSON', 'PENDING')] }, 'p0')).toBe(false);
    expect(boxWaits({ ...cls, pendingChanges: [waiting('ADD_PERSON', 'SENDING')] }, 'p0')).toBe(true);
  });
  test('a waiting remove, correction or Current mark: yes; someone else, or a refused change: no', () => {
    for (const kind of ['REMOVE_PERSON', 'CORRECT', 'ENDED_CURRENT'] as const) expect(boxWaits({ ...cls, pendingChanges: [waiting(kind, 'PENDING')] }, 'p0')).toBe(true);
    expect(boxWaits({ ...cls, pendingChanges: [waiting('REMOVE_PERSON', 'PENDING', 'p9')] }, 'p0')).toBe(false);
    expect(boxWaits({ ...cls, pendingChanges: [waiting('REMOVE_PERSON', 'FAILED')] }, 'p0')).toBe(false);
  });
});
