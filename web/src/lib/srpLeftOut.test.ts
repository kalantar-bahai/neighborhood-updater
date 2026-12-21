import { describe, expect, test } from 'vitest';
import type { SrpLeftOut, SrpReadPart } from './clusterNotebook/admin';
import { leftOutByLocality, leftOutCount, leftOutTotal } from './srpLeftOut';

// #488: the records SRP reads left out that are still open.
const TWO_DATES = 'SRP holds two different birthdates for them.', SAME = 'Someone here has the same name.';
let n = 0;
const rec = (over: Partial<SrpLeftOut> = {}): SrpLeftOut => ({
  id: `r${++n}`, locality: 'Maple Grove', kind: 'PERSON', name: 'Max Example', neighbourhood: 'Birch Row', startDate: null,
  code: 'birthdate_mismatch', reason: TWO_DATES, srpMessage: null, possibleDuplicate: null, alike: 1, ...over,
});

describe('leftOutByLocality', () => {
  test('by locality, then each reason once with its records', () => {
    const groups = leftOutByLocality([rec(), rec({ name: 'Ana Sample', code: 'possible_duplicate', reason: SAME, neighbourhood: null }), rec({ name: 'Cy Sample' }), rec({ locality: 'Elm Court' })]);
    expect(groups.map(g => [g.locality, g.count, g.reasons.map(r => [r.reason, r.records.map(x => x.text)])])).toEqual([
      ['Elm Court', 1, [[TWO_DATES, ['Max Example · Birch Row']]]],
      ['Maple Grove', 3, [[TWO_DATES, ['Max Example · Birch Row', 'Cy Sample · Birch Row']], [SAME, ['Ana Sample']]]],
    ]);
  });
  test('the kind when it is not a person; an activity has no name, so its neighborhood and start', () => {
    const text = (over: Partial<SrpLeftOut>) => leftOutByLocality([rec(over)])[0].reasons[0].records[0].text;
    expect(text({ kind: 'CHILDRENS_CLASS', name: null, startDate: '2025-09-01' })).toBe("Children's class · Birch Row · from Sep 1, 2025");
    expect(text({ kind: 'NEIGHBOURHOOD', name: 'Birch Row', neighbourhood: null })).toBe('Neighborhood · Birch Row');
    expect(text({ name: null, neighbourhood: null })).toBe('Person');
  });
  test('look-alikes are one line, and count as the records they are', () => {
    const list = [rec({ kind: 'STUDY_CIRCLE', name: null, alike: 3 }), rec()];
    const [g] = leftOutByLocality(list);
    expect(g.count).toBe(4);
    expect(g.reasons[0].records[0].text).toBe('Study circle · Birch Row · 3 that look the same');
    expect(leftOutTotal(list)).toBe(4);
  });
  // #545: SRP's own words for each record, when it gave any, and the code to find it by (a made-up message here).
  test("SRP's own message for each record, verbatim, and its code", () => {
    const [r] = leftOutByLocality([rec({ code: 'O067', srpMessage: '  The record is incomplete. ' }), rec({ code: 'O067' })])[0].reasons;
    expect(r.code).toBe('O067');
    expect(r.records.map(x => x.srpMessage)).toEqual(['The record is incomplete.', null]);
    expect(leftOutByLocality([rec({ srpMessage: '   ' })])[0].reasons[0].records[0].srpMessage).toBeNull();
  });
  test('who it may be, to open them', () => {
    const possibleDuplicate = { id: 'p1', firstName: 'Ana', familyName: 'Sample', middleNames: null, nickname: null, inSrp: false } as SrpLeftOut['possibleDuplicate'];
    expect(leftOutByLocality([rec({ possibleDuplicate })])[0].reasons[0].records[0].same).toEqual({ id: 'p1', name: 'Ana Sample', inSrp: false });
  });
});

describe('leftOutCount', () => {
  const parts = (...leftOut: (number | null | undefined)[]): SrpReadPart[] => leftOut.map((x, i) => ({ name: `p${i}`, done: true, leftOut: x }));
  test('adds up the parts; a part without one (the rosters) is skipped', () => {
    expect(leftOutCount(parts(1, 2, null))).toBe(3);
    expect(leftOutCount(parts(0, 0, null))).toBe(0);
  });
  test('unknown, not 0, for a read made before it was counted', () => {
    expect(leftOutCount(parts(null, undefined))).toBeNull();
    expect(leftOutCount([])).toBeNull();
  });
});
