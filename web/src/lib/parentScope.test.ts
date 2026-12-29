import { describe, expect, it } from 'vitest';
import type { PermissionSet } from './clusterNotebook';
import { NO_ACCESS, breakdownRows, isIncluding, childTag, groupEstimate, likelyChildCount, shownFigure, itemPermissions, readScope, scopeSwitchLabel, totalsCaption, writeScope } from './parentScope';

const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };

describe('readScope / writeScope', () => {
  it('defaults to including when nothing usable is stored', () => {
    expect(readScope(null)).toBe('including');
    expect(readScope(throwing)).toBe('including');
    expect(readScope({ getItem: () => null })).toBe('including');
    expect(readScope({ getItem: () => 'bogus' })).toBe('including');
  });
  it('reads a stored choice', () => {
    expect(readScope({ getItem: k => (k === 'nucleusScope' ? 'only' : null) })).toBe('only');
    expect(readScope({ getItem: () => 'including' })).toBe('including');
  });
  it('writes under nucleusScope, and never throws', () => {
    const saved: Record<string, string> = {};
    writeScope({ setItem: (k, v) => { saved[k] = v; } }, 'only');
    expect(saved).toEqual({ nucleusScope: 'only' });
    expect(() => writeScope(throwing, 'only')).not.toThrow();
    expect(() => writeScope(null, 'only')).not.toThrow();
  });
});

describe('scopeSwitchLabel', () => {
  it('no switch without children', () => {
    expect(scopeSwitchLabel(0)).toBeNull();
  });
  it('counts the children', () => {
    expect(scopeSwitchLabel(1)).toBe('Including 1 child neighbourhood');
    expect(scopeSwitchLabel(3)).toBe('Including 3 child neighbourhoods');
  });
});

// #550: an Area's page is always over what it includes; its totals never count up to the locality or cluster.
describe('an Area page', () => {
  it('is always "including" once it includes any, whatever the switch says', () => {
    expect(isIncluding('Area', 'only', 3)).toBe(true);
    expect(isIncluding('Area', 'including', 0)).toBe(false);
    expect(isIncluding('Neighborhood', 'only', 3)).toBe(false);
    expect(isIncluding('Neighborhood', 'including', 3)).toBe(true);
  });
  it('its totals say they are not added up', () => {
    expect(totalsCaption(1, true)).toBe('Totals for 1 neighbourhood · not added to the locality or cluster');
    expect(totalsCaption(3, true)).toBe('Totals for 3 neighbourhoods · not added to the locality or cluster');
  });
});

describe('totalsCaption', () => {
  it('says what the totals cover and that they are read only', () => {
    expect(totalsCaption(1)).toBe('Totals for this and 1 child neighbourhood · read only');
    expect(totalsCaption(3)).toBe('Totals for this and 3 child neighbourhoods · read only');
  });
});

describe('childTag', () => {
  it("tags only a child's items", () => {
    expect(childTag('Maple Court', 'Maple Court')).toBe('');
    expect(childTag('Maple Court', 'Maple Annex')).toBe(' · Maple Annex');
  });
});

describe('itemPermissions', () => {
  const perms = (canWrite: boolean): PermissionSet => ({ ...NO_ACCESS, canRead: true, canWrite });
  const all = { 'maple court': perms(true), 'maple annex': perms(false) };
  it("uses the row's own nucleus, not the page's", () => {
    expect(itemPermissions('Maple Annex', all).canWrite).toBe(false);
    expect(itemPermissions('Maple Court', all).canWrite).toBe(true);
    expect(itemPermissions(' maple COURT ', all).canWrite).toBe(true);
  });
  it('no access for a nucleus not in the map', () => {
    expect(itemPermissions('Elsewhere', all)).toEqual(NO_ACCESS);
  });
});

describe('breakdownRows (the ⓘ table)', () => {
  type F = { population: number | null; inConversation: number | null };
  const byNucleus: { nucleus: { id: string; name: string }; figures: F }[] = [
    { nucleus: { id: 'n1', name: 'Maple Court' }, figures: { population: 300, inConversation: null } },
    { nucleus: { id: 'n2', name: 'Maple Annex' }, figures: { population: 21, inConversation: 3 } },
  ];
  const totals: F = { population: 321, inConversation: 3 };
  it("keeps the server's order, ends with the total, and leaves 'not recorded' empty", () => {
    expect(breakdownRows(byNucleus, totals, ['population', 'inConversation'])).toEqual([
      { name: 'Maple Court', cells: [300, null], total: false, muted: [false, false] },
      { name: 'Maple Annex', cells: [21, 3], total: false, muted: [false, false] },
      { name: 'Total', cells: [321, 3], total: true, muted: [false, false] },
    ]);
  });
  it("a whole locality gets its own row, and a nucleus whose population it stands in for is muted (#632)", () => {
    const rows = [{ ...byNucleus[0], populationCounted: false }, { ...byNucleus[1], populationCounted: true }];
    expect(breakdownRows(rows, { population: 5000, inConversation: 3 }, ['population', 'inConversation'],
      [{ name: 'Locality A', population: 5000 }])).toEqual([
      { name: 'Maple Court', cells: [300, null], total: false, muted: [true, false] },
      { name: 'Maple Annex', cells: [21, 3], total: false, muted: [false, false] },
      { name: 'Locality A', cells: [5000, null], total: false, muted: [false, false] },
      { name: 'Total', cells: [5000, 3], total: true, muted: [false, false] },
    ]);
  });
  it("a whole locality with no population recorded stays empty, never 0", () => {
    expect(breakdownRows([], { population: null, inConversation: null }, ['population', 'inConversation'],
      [{ name: 'Locality A', population: null }])[0]).toEqual(
      { name: 'Locality A', cells: [null, null], total: false, muted: [false, false] });
  });
  it("a table without a population column mutes nothing", () => {
    const rows = [{ ...byNucleus[1], populationCounted: false }];
    expect(breakdownRows(rows, totals, ['inConversation'])[0].muted).toEqual([false]);
  });
});

describe('groupEstimate (the circle in "including")', () => {
  const totals = { population: 400, households: 120, connectedPopulation: 50, connectedHouseholds: 15, inConversation: 3,
    inCommunityActivities: null, protagonists: null, devotionalHosts: 1, inEducationalActivities: null,
    educationalFacilitators: null, helpingOthers: null, accompanying: 2 };
  it("reads each estimate from the group's totals, as the form shows it", () => {
    expect(groupEstimate('totalPop', totals)).toBe('400');
    expect(groupEstimate('inConversation', totals)).toBe('3');
    expect(groupEstimate('accompanying', totals)).toBe('2');
  });
  it('not recorded anywhere stays empty, never 0', () => {
    expect(groupEstimate('protagonists', totals)).toBe('');
  });
});

describe('likelyChildCount (the first guess, before the server says)', () => {
  const row = (nucleus: string, parentNucleus: string, nucleusType = 'Neighborhood') => ({ nucleus, parentNucleus, nucleusType });
  const rows = [
    row('Maple Court', ''), row('Maple Annex', 'Maple Court'), row('Annex Corner', 'Maple Annex'),
    row('Example Network', 'Maple Court', 'Network'), row('Net Child', 'Example Network'), row('Cedar Walk', ''),
  ];
  it('counts Neighborhood descendants through Neighborhoods only, as the server does', () => {
    expect(likelyChildCount(rows, 'Maple Court')).toBe(2);
    expect(likelyChildCount(rows, 'Maple Annex')).toBe(1);
    expect(likelyChildCount(rows, 'Cedar Walk')).toBe(0);
  });
  it('a nucleus that is not a Neighborhood has none', () => {
    expect(likelyChildCount(rows, 'Example Network')).toBe(0);
  });
  // #550: an Area includes nuclei (not on Home's rows); its page counts them from the server.
  it('an Area has none from parent links', () => {
    const withArea = [...rows, row('North Area', '', 'Area'), row('Cedar Walk', 'North Area')];
    expect(likelyChildCount(withArea, 'North Area')).toBe(0);
  });
});

describe('shownFigure (the circle and the Overview follow the switch, #193)', () => {
  const totals = { population: 421, households: 120, connectedPopulation: 50, connectedHouseholds: 15, inConversation: 5,
    inCommunityActivities: null, protagonists: null, devotionalHosts: null, inEducationalActivities: null,
    educationalFacilitators: null, helpingOthers: null, accompanying: null };
  it('"including" shows the totals', () => {
    expect(shownFigure('totalPop', true, totals, '400')).toBe('421');
    expect(shownFigure('inConversation', true, totals, '')).toBe('5');
  });
  it('"this neighbourhood only" (or no children) shows this nucleus\'s own figure', () => {
    expect(shownFigure('totalPop', false, totals, '400')).toBe('400');
    expect(shownFigure('totalPop', false, null, '400')).toBe('400');
  });
  it('"including" while the totals load shows nothing, never the own figure', () => {
    expect(shownFigure('totalPop', true, null, '400')).toBe('');
  });
});
