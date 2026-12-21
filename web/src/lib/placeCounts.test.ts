import { describe, expect, it } from 'vitest';
import { activitiesTitle, activityTotalsFor, countsFor, listTitle, placeFigures, type PlaceCountRow } from './placeCounts';

const row = (side: PlaceCountRow['side'], registered: PlaceCountRow['registered'], n: number): PlaceCountRow => ({
  side, registered, people: 12, families: 3, activitiesRunning: 1200, inConversation: n, inCommunityActivities: 2, protagonists: 3, devotionalHosts: 4, inEducationalActivities: 5,
  educationalFacilitators: 6, helpingOthers: 7, accompanying: 0,
});

describe('a place’s counts', () => {
  it('finds the row by its two choices, not by where it stands', () => {
    const rows = [row('NOT_IN_NUCLEUS', 'REGISTERED', 9), row('EVERYONE', 'ALL', 1)];
    expect(countsFor(rows, { side: 'EVERYONE', registered: 'ALL' })?.inConversation).toBe(1);
    expect(countsFor(rows, { side: 'NOT_IN_NUCLEUS', registered: 'REGISTERED' })?.inConversation).toBe(9);
    expect(countsFor(rows, { side: 'EVERYONE', registered: 'REGISTERED' })).toBeNull();
  });
  it('shows a real 0 as 0, and blank while there is no answer', () => {
    const f = placeFigures(row('EVERYONE', 'ALL', 1));
    expect([f('inConversation'), f('accompanying')]).toEqual(['1', '0']);
    expect(placeFigures(null)('accompanying')).toBe('');
  });
  it('are in the cards’ titles, the activities’ never as if filtered by registration', () => {
    expect([listTitle('People', undefined), listTitle('People', 0)]).toEqual(['People', 'People · 0']);
    expect(activitiesTitle(null)).toBe('Activities');
    expect(activitiesTitle(row('EVERYONE', 'ALL', 1))).toBe('Activities · 1,200');
    expect(activitiesTitle(row('EVERYONE', 'REGISTERED', 1))).toBe('Activities · 1,200, registered or not');
  });
});

describe('a place’s activities table (#538)', () => {
  const c = (n: number | null) => ({ number: n, participants: n, participantsFof: n });
  const t = (n: number | null) => ({ devotionalGathering: c(n), childrensClasses: c(1), juniorYouthGroups: c(2), studyCircles: c(3) });
  const counts = { counts: [], feastAverage: null, holyDayAverage: null, everyone: t(5), notInNucleus: t(null) };
  it('is the side the page shows, null figures kept as not recorded', () => {
    expect(activityTotalsFor(counts, 'EVERYONE')?.devotionalGathering.number).toBe(5);
    expect(activityTotalsFor(counts, 'NOT_IN_NUCLEUS')?.devotionalGathering.number).toBeNull();
    expect(activityTotalsFor(null, 'EVERYONE')).toBeNull();
    expect(activityTotalsFor({ ...counts, everyone: undefined }, 'EVERYONE')).toBeNull();
  });
});
