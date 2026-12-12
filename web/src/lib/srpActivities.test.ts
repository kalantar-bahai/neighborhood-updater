import { describe, expect, it } from 'vitest';
import { srpActivityEntries, srpBookLines, srpCheckPending, srpEmptyText, srpGaveUpText, srpStatusText, canRetrySrpCheck } from './srpActivities';
import type { PersonSrpActivities, SrpActivityEntry, SrpBookRecord } from './clusterNotebook';

const now = new Date('2026-12-06T20:00:00Z');
const check = (over: Partial<PersonSrpActivities> = {}): PersonSrpActivities => ({
  status: 'DONE', requestedAt: '2026-12-06T19:50:00Z', startedAt: '2026-12-06T19:50:05Z', checkedAt: '2026-12-06T19:50:20Z',
  error: null, entries: [], books: [], ...over,
});
const entry = (over: Partial<SrpActivityEntry> = {}): SrpActivityEntry => ({
  activityId: null, type: 'cc', locality: 'Westbrook', notReadHere: true, notOnOurRoster: false, rostersReadAt: null,
  items: [{ title: 'Grade 1', role: 'PARTICIPANT', completed: true, startDate: '2022-09-04', completedDate: '2023-01-15' }], ...over,
});

describe('srpStatusText', () => {
  it('says it is checking before the first answer and while the worker runs it', () => {
    expect(srpStatusText(null, now)).toBe('Checking SRP…');
    expect(srpStatusText(check({ status: 'RUNNING', checkedAt: null }), now)).toBe('Checking SRP…');
    expect(srpStatusText(check({ status: 'PENDING', startedAt: null, checkedAt: null, requestedAt: '2026-12-06T19:59:40Z' }), now)).toBe('Checking SRP…');
  });
  it('says how long a check has waited for the worker', () => {
    expect(srpStatusText(check({ status: 'PENDING', startedAt: null, checkedAt: null, requestedAt: '2026-12-06T19:48:00Z' }), now))
      .toBe('Checking SRP… waiting for the worker (asked 12 min ago)');
  });
  it('says when SRP was checked', () => {
    expect(srpStatusText(check(), now)).toBe('Checked in SRP 9 min ago');
  });
  it('words the other outcomes', () => {
    expect(srpStatusText(check({ status: 'NOT_FOUND' }), now)).toBe("SRP doesn't have this person.");
    // #368: after a failure cluster-notebook waits 10 minutes (retryAfter) before asking SRP again; Try again shows after.
    expect(srpStatusText(check({ status: 'FAILED', error: 'TIMEOUT', retryAfter: null }), now)).toBe("Couldn't check SRP.");
    expect(srpStatusText(check({ status: 'FAILED', error: 'TIMEOUT', retryAfter: '2026-12-06T20:07:30Z' }), now))
      .toBe("Couldn't check SRP. You can try again in 8 min.");
    expect(srpStatusText(check({ status: 'FAILED', error: 'NOT_IN_SRP' }), now)).toBe("This person isn't in SRP yet.");
  });
});

describe('srpCheckPending', () => {
  it('is true only while the check waits or runs', () => {
    expect(srpCheckPending(check({ status: 'PENDING' }))).toBe(true);
    expect(srpCheckPending(check({ status: 'RUNNING' }))).toBe(true);
    expect(srpCheckPending(check())).toBe(false);
    expect(srpCheckPending(null)).toBe(false);
  });
});

describe('srpActivityEntries', () => {
  it('words an item the approved way', () => {
    expect(srpActivityEntries([entry()], new Set(), now)).toEqual([
      { key: 'Westbrook:cc:0', lines: ["Grade 1, children's class, Westbrook (not read here), completed 2023-01"], note: null },
    ]);
  });
  it('leaves out activities already listed above', () => {
    expect(srpActivityEntries([entry({ activityId: 'a1', notReadHere: false })], new Set(['a1']), now)).toEqual([]);
  });
  it('names a facilitator or co-facilitator, and an item not completed by its start', () => {
    const items = [
      { title: 'Book 1', role: 'FACILITATOR' as const, completed: false, startDate: '2026-10-02', completedDate: null },
      { title: 'Book 2', role: 'CO_FACILITATOR' as const, completed: false, startDate: null, completedDate: null },
    ];
    expect(srpActivityEntries([entry({ type: 'sc', notReadHere: false, activityId: 'a2', items })], new Set(), now)[0].lines)
      .toEqual(['Book 1, study circle, Westbrook, facilitator, started 2026-10', 'Book 2, study circle, Westbrook, co-facilitator, no start date in SRP']);
  });
  // The owner (2026-12-12): SRP has lately returned some activities with no start date. Say so plainly rather than leave
  // the date out silently.
  // Coordinator (2026-12-12): whenever the start date is missing, completed ones above all (they can't be not started yet).
  it('says plainly whenever SRP gives an item no start date', () => {
    const items = [
      { title: 'Grade 1', role: 'PARTICIPANT' as const, completed: false, startDate: null, completedDate: null },
      { title: 'Grade 2', role: 'PARTICIPANT' as const, completed: true, startDate: null, completedDate: null },
      { title: 'Grade 3', role: 'PARTICIPANT' as const, completed: true, startDate: null, completedDate: '2024-06-01' },
    ];
    expect(srpActivityEntries([entry({ notReadHere: false, items })], new Set(), now)[0].lines).toEqual([
      "Grade 1, children's class, Westbrook, no start date in SRP",
      "Grade 2, children's class, Westbrook, completed, no start date in SRP",
      "Grade 3, children's class, Westbrook, completed 2024-06, no start date in SRP",
    ]);
    const dated = [{ title: 'Grade 4', role: 'PARTICIPANT' as const, completed: true, startDate: '2024-09-01', completedDate: '2025-06-01' }];
    expect(srpActivityEntries([entry({ notReadHere: false, items: dated })], new Set(), now)[0].lines).toEqual(["Grade 4, children's class, Westbrook, completed 2025-06"]);
  });
  it('notes an activity whose list here lacks them', () => {
    const e = entry({ activityId: 'a3', notReadHere: false, notOnOurRoster: true, rostersReadAt: '2026-12-03T19:00:00Z' });
    expect(srpActivityEntries([e], new Set(), now)[0].note).toBe('Not on our list for this activity (read 3 days ago).');
  });
  it('words an entry with no items by its type and place', () => {
    expect(srpActivityEntries([entry({ type: 'jyg', items: [] })], new Set(), now)[0].lines).toEqual(['Junior youth group, Westbrook (not read here)']);
  });
});

describe('srpEmptyText', () => {
  it('says why nothing is listed', () => {
    expect(srpEmptyText(0)).toBe('SRP lists no activities for them.');
    expect(srpEmptyText(2)).toBe('SRP lists nothing beyond the activities above.');
  });
});

const book = (over: Partial<SrpBookRecord> = {}): SrpBookRecord => ({
  activityType: 'study_circle', studyItem: 'Book 1', title: 'Book 1: Reflections on the Life of the Spirit', role: 'participant',
  completed: true, completedDate: '2021-05-30', linked: false, ...over,
});

describe('srpBookLines', () => {
  it('lists the person\'s own records with the short name first and SRP\'s long title under it', () => {
    expect(srpBookLines([book()])).toEqual([
      { key: 'study_circle:Book 1:participant:0', line: 'Book 1, study circle, completed 2021-05', title: 'Book 1: Reflections on the Life of the Spirit' },
    ]);
  });
  it('leaves out records an activity keeps: they are shown under that activity', () => {
    expect(srpBookLines([book({ linked: true })])).toEqual([]);
  });
  it('names the facilitator role, the type in words, and records not completed', () => {
    expect(srpBookLines([
      book({ activityType: 'children_class', studyItem: 'Grade 2', title: null, role: 'facilitator', completed: false, completedDate: null }),
      book({ activityType: 'junior_youth_group', studyItem: 'Wellspring of Joy', title: 'Wellspring of Joy', completedDate: null }),
    ]).map(b => [b.line, b.title])).toEqual([
      ["Grade 2, children's class, facilitator, not completed", null],
      ['Wellspring of Joy, junior youth group, completed', null],
    ]);
  });
  it('shows an unknown type as given', () => {
    expect(srpBookLines([book({ activityType: 'devotional', title: null })])[0].line).toBe('Book 1, devotional, completed 2021-05');
  });
});

describe('srpEmptyText with books', () => {
  it('counts the person\'s own records as something SRP lists', () => {
    expect(srpEmptyText(0, 1)).toBe('SRP lists nothing beyond the activities above.');
    expect(srpEmptyText(0, 0)).toBe('SRP lists no activities for them.');
  });
});

describe('srpGaveUpText (#368)', () => {
  it('says plainly that SRP has not answered yet, and how to see the answer later', () => {
    expect(srpGaveUpText).toBe("SRP hasn't answered yet. Close this and open it again later to see the answer.");
  });
});

describe('canRetrySrpCheck (#368)', () => {
  const now = new Date('2026-12-06T20:00:00Z');
  it('only after a failure, and only once its cooldown (retryAfter) has passed', () => {
    expect(canRetrySrpCheck(check({ status: 'FAILED', error: 'TIMEOUT', retryAfter: null }), now)).toBe(true);
    expect(canRetrySrpCheck(check({ status: 'FAILED', error: 'TIMEOUT', retryAfter: '2026-12-06T19:59:00Z' }), now)).toBe(true);
    expect(canRetrySrpCheck(check({ status: 'FAILED', error: 'TIMEOUT', retryAfter: '2026-12-06T20:05:00Z' }), now)).toBe(false);
    expect(canRetrySrpCheck(check({ status: 'FAILED', error: 'NOT_IN_SRP', retryAfter: null }), now)).toBe(false);
    expect(canRetrySrpCheck(check({ status: 'DONE' }), now)).toBe(false);
    expect(canRetrySrpCheck(null, now)).toBe(false);
  });
});
