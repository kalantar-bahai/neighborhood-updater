import { describe, expect, it } from 'vitest';
import { activityListAsOf, personActivitiesAsOf } from './rostersRead';

const now = new Date('2026-12-06T20:00:00Z');
const threeDays = '2026-12-03T19:00:00Z';

describe('activityListAsOf', () => {
  it('says how old the activity list is', () => {
    expect(activityListAsOf(threeDays, now)).toBe('Activity list as of 3 days ago');
  });
  it('says so when the list was never read', () => {
    expect(activityListAsOf(null, now)).toBe('Activity list not read from SRP yet');
  });
});

describe('personActivitiesAsOf', () => {
  const entry = (localityName: string | null, rostersReadAt: string | null) => ({ localityName, rostersReadAt });
  it('gives one line per locality, in the order they first appear', () => {
    expect(personActivitiesAsOf([
      entry('Westbrook', threeDays), entry('Hazelside', '2026-12-06T19:30:00Z'), entry('Westbrook', threeDays),
    ], now)).toEqual(['Westbrook activities as of 3 days ago', 'Hazelside activities as of just now']);
  });
  it('says when a locality was never read', () => {
    expect(personActivitiesAsOf([entry('Westbrook', null)], now)).toEqual(['Westbrook activities not read from SRP yet']);
  });
  it('words an entry with no locality without a name', () => {
    expect(personActivitiesAsOf([entry(null, threeDays)], now)).toEqual(['Activities as of 3 days ago']);
  });
  it('gives nothing for no activities', () => {
    expect(personActivitiesAsOf([], now)).toEqual([]);
  });
});
