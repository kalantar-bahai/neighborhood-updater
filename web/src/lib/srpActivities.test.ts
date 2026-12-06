import { describe, expect, it } from 'vitest';
import { srpActivityEntries, srpCheckPending, srpEmptyText, srpStatusText } from './srpActivities';
import type { PersonSrpActivities, SrpActivityEntry } from './clusterNotebook';

const now = new Date('2026-12-06T20:00:00Z');
const check = (over: Partial<PersonSrpActivities> = {}): PersonSrpActivities => ({
  status: 'DONE', requestedAt: '2026-12-06T19:50:00Z', startedAt: '2026-12-06T19:50:05Z', checkedAt: '2026-12-06T19:50:20Z',
  error: null, entries: [], ...over,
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
    expect(srpStatusText(check({ status: 'FAILED', error: 'TIMEOUT' }), now)).toBe("Couldn't check SRP. Open this again to try again.");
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
      .toEqual(['Book 1, study circle, Westbrook, facilitator, started 2026-10', 'Book 2, study circle, Westbrook, co-facilitator']);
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
