import { describe, expect, test } from 'vitest';
import type { AdminPlace } from './clusterNotebook';
import { adminActivityFromSearch, adminActivityHref, groupUnlinked, nucleusChoices, splitLinkedHere } from './activityLinks';

const place = (id: string, name: string, type: AdminPlace['type'], parentId: string | null, inSrp = false): AdminPlace => ({ id, name, type, parentId, parentName: null, inSrp });
const places: AdminPlace[] = [
  place('c', 'Example Cluster', 'cluster', null),
  place('l1', 'Locality B', 'locality', 'c'),
  place('l2', 'Locality A', 'locality', 'c'),
  place('s1', 'Downtown', 'setting', 'l1'),
  place('n1', 'Maple Court', 'nucleus', 'l1', true),
  place('n2', 'Cedar Walk', 'nucleus', 's1'),
  place('n3', 'Birch Row', 'nucleus', 'l2'),
  place('n4', 'Example Network', 'nucleus', 'c'),
];

describe('nucleusChoices', () => {
  test("the activity's locality first (also through a setting), then the rest, each by name", () => {
    expect(nucleusChoices(places, 'Locality B').map(c => [c.name, c.locality])).toEqual([
      ['Cedar Walk', 'Locality B'], ['Maple Court', 'Locality B'], ['Birch Row', 'Locality A'], ['Example Network', null],
    ]);
  });

  test('without a locality, all by name', () => {
    expect(nucleusChoices(places, null).map(c => c.name)).toEqual(['Birch Row', 'Cedar Walk', 'Example Network', 'Maple Court']);
  });
});

test('a nucleus SRP has can be seen but not chosen yet', () => {
  expect(nucleusChoices(places, 'Locality B').map(c => [c.name, c.inSrp])).toEqual([
    ['Cedar Walk', false], ['Maple Court', true], ['Birch Row', false], ['Example Network', false],
  ]);
});

describe('groupUnlinked', () => {
  const a = (id: string, localityName: string | null, completed = false) => ({ id, localityName, completed });
  test('by locality in the order given, running and finished apart', () => {
    expect(groupUnlinked([a('1', 'Locality A'), a('2', 'Locality A', true), a('3', null), a('4', 'Locality B')])).toEqual([
      { locality: 'Locality A', running: [a('1', 'Locality A')], finished: [a('2', 'Locality A', true)] },
      { locality: null, running: [a('3', null)], finished: [] },
      { locality: 'Locality B', running: [a('4', 'Locality B')], finished: [] },
    ]);
  });
});

describe('admin activity address (#267)', () => {
  test('the Admin page with a cluster and an activity, and back again', () => {
    expect(adminActivityHref('XX-001 Cluster A', 'a 1')).toBe('/admin?cluster=XX-001+Cluster+A&activity=a+1');
    expect(adminActivityFromSearch('?cluster=XX-001+Cluster+A&activity=a+1')).toEqual({ cluster: 'XX-001 Cluster A', activityId: 'a 1' });
  });

  test('nothing without both', () => {
    expect(adminActivityFromSearch('')).toBeNull();
    expect(adminActivityFromSearch('?activity=a1')).toBeNull();
    expect(adminActivityFromSearch('?cluster=North&activity=%20')).toBeNull();
  });
});

describe('splitLinkedHere (#276)', () => {
  // cluster-notebook's list keeps activities linked here (to a nucleus SRP doesn't have) so they can be unlinked.
  test('truly unlinked apart from those linked here, each by place name', () => {
    const a = (id: string, linkedHere: boolean, placeName = 'Locality A') => ({ id, linkedHere, placeName });
    expect(splitLinkedHere([a('1', false), a('2', true, 'North Population'), a('3', true, 'Example Network'), a('4', false)])).toEqual({
      unlinked: [a('1', false), a('4', false)],
      linkedHere: [a('3', true, 'Example Network'), a('2', true, 'North Population')],
    });
  });
});
