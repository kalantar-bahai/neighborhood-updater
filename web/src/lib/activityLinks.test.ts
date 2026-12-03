import { describe, expect, test } from 'vitest';
import type { AdminPlace } from './clusterNotebook';
import { groupUnlinked, nucleusChoices } from './activityLinks';

const place = (id: string, name: string, type: AdminPlace['type'], parentId: string | null): AdminPlace => ({ id, name, type, parentId, parentName: null });
const places: AdminPlace[] = [
  place('c', 'Example Cluster', 'cluster', null),
  place('l1', 'Chapel Hill', 'locality', 'c'),
  place('l2', 'Carrboro', 'locality', 'c'),
  place('s1', 'Downtown', 'setting', 'l1'),
  place('n1', 'Maple Court', 'nucleus', 'l1'),
  place('n2', 'Cedar Walk', 'nucleus', 's1'),
  place('n3', 'Birch Row', 'nucleus', 'l2'),
  place('n4', 'Example Network', 'nucleus', 'c'),
];

describe('nucleusChoices', () => {
  test("the activity's locality first (also through a setting), then the rest, each by name", () => {
    expect(nucleusChoices(places, 'Chapel Hill').map(c => [c.name, c.locality])).toEqual([
      ['Cedar Walk', 'Chapel Hill'], ['Maple Court', 'Chapel Hill'], ['Birch Row', 'Carrboro'], ['Example Network', null],
    ]);
  });

  test('without a locality, all by name', () => {
    expect(nucleusChoices(places, null).map(c => c.name)).toEqual(['Birch Row', 'Cedar Walk', 'Example Network', 'Maple Court']);
  });
});

describe('groupUnlinked', () => {
  const a = (id: string, localityName: string | null, completed = false) => ({ id, localityName, completed });
  test('by locality in the order given, running and finished apart', () => {
    expect(groupUnlinked([a('1', 'Carrboro'), a('2', 'Carrboro', true), a('3', null), a('4', 'Chapel Hill')])).toEqual([
      { locality: 'Carrboro', running: [a('1', 'Carrboro')], finished: [a('2', 'Carrboro', true)] },
      { locality: null, running: [a('3', null)], finished: [] },
      { locality: 'Chapel Hill', running: [a('4', 'Chapel Hill')], finished: [] },
    ]);
  });
});
