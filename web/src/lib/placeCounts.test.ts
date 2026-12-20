import { describe, expect, it } from 'vitest';
import { countsFor, placeFigures, type PlaceCountRow } from './placeCounts';

const row = (side: PlaceCountRow['side'], registered: PlaceCountRow['registered'], n: number): PlaceCountRow => ({
  side, registered, inConversation: n, inCommunityActivities: 2, protagonists: 3, devotionalHosts: 4, inEducationalActivities: 5,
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
});
