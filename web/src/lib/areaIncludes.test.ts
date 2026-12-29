import { describe, expect, test } from 'vitest';
import { areaAddPlaces, countyLine, countyPickerRows, includeChanges, includeWhere, localityLine, localityPickerRows, pickerRows } from './areaIncludes';

// Made-up nuclei: pieces of one lived neighbourhood (N) in three block-group nuclei.
const a = { id: 'n1', name: 'Alder - N', parentName: 'Alder', locality: 'Elmtown' };
const b = { id: 'n2', name: 'Birch - N', parentName: null, locality: 'Elmtown' };
const c = { id: 'n3', name: 'Cedar - N', parentName: null, locality: null };

describe('Area includes (#550)', () => {
  test('where each really sits: its parent, else its locality', () => {
    expect(includeWhere(a)).toBe('Alder');
    expect(includeWhere(b)).toBe('Elmtown');
    expect(includeWhere(c)).toBeNull();
  });

  test('the picker lists what is included (ticked) and what may be added, by name, filtered', () => {
    expect(pickerRows([b], [c, a], '').map(r => [r.id, r.ticked])).toEqual([['n1', false], ['n2', true], ['n3', false]]);
    expect(pickerRows([b], [c, a], ' alder ').map(r => r.id)).toEqual(['n1']);
  });

  test('what Save sends: the newly ticked, and the unticked that were included', () => {
    expect(includeChanges(['n2'], new Set(['n1']))).toEqual({ add: ['n1'], remove: ['n2'] });
    expect(includeChanges(['n2'], new Set(['n2']))).toEqual({ add: [], remove: [] });
  });
});

// Adding a person on an Area's page (#550): one of its included Neighborhoods, else the Area's locality; on a cluster
// Area, else the cluster (no place sent).
describe('areaAddPlaces', () => {
  const types = { 'Alder - N': 'Neighborhood', 'Birch - N': 'Neighborhood', 'Cedar - N': 'Network' } as Record<string, string>;
  const net = { ...c, name: 'Cedar - N' };
  test('a locality Area: its Neighborhoods, then its locality, chosen at first', () => {
    expect(areaAddPlaces([b, a, net], n => types[n], { id: 'L1', name: 'Elmtown' }))
      .toEqual({ only: ['Alder - N', 'Birch - N'], atLocalities: [{ id: 'L1', name: 'Elmtown' }], start: 'locality:L1', optional: false });
  });
  test('a cluster Area: its Neighborhoods, none required', () => {
    expect(areaAddPlaces([a], n => types[n], null)).toEqual({ only: ['Alder - N'], atLocalities: undefined, start: null, optional: true });
  });
});

// #626 (cluster-notebook #742): a cluster Area includes whole localities.
describe('Area localities (#626)', () => {
  const la = { id: 'l1', name: 'Locality A', nucleusCount: 3, peopleNotInNucleus: 41, byName: true, county: null };
  test('a locality row: its nuclei and the people in none', () => {
    expect(localityLine(la)).toBe('3 nuclei · 41 not in a nucleus');
    expect(localityLine({ ...la, nucleusCount: 1, peopleNotInNucleus: 1 })).toBe('1 nucleus · 1 not in a nucleus');
    expect(localityLine({ ...la, nucleusCount: 0, peopleNotInNucleus: 0 })).toBe('0 nuclei · 0 not in a nucleus');
  });
  test('the picker: included ticked, candidates unticked, by name, a query keeps matches', () => {
    const lb = { id: 'l2', name: 'Locality B' }, lc = { id: 'l3', name: 'Another C' };
    expect(localityPickerRows([la], [lb, lc], '')).toEqual([
      { id: 'l3', name: 'Another C', ticked: false },
      { id: 'l1', name: 'Locality A', ticked: true },
      { id: 'l2', name: 'Locality B', ticked: false },
    ]);
    expect(localityPickerRows([la], [lb, lc], 'b').map(r => r.id)).toEqual(['l2']);
  });
});


// #631 (cluster-notebook #751): a cluster Area includes whole counties, by name, kept live.
describe('Area counties (#631)', () => {
  const cc = { name: 'County C', localityCount: 4 };
  test('a county row: its name and how many localities it holds', () => {
    expect(countyLine(cc)).toBe('County C · 4 localities');
    expect(countyLine({ ...cc, localityCount: 1 })).toBe('County C · 1 locality');
    expect(countyLine({ ...cc, localityCount: 0 })).toBe('County C · 0 localities');
  });
  test('the picker: included ticked, candidates unticked, by name, a query keeps matches', () => {
    const cd = { name: 'County D', localityCount: 2 }, ab = { name: 'Another County', localityCount: 1 };
    expect(countyPickerRows([cc], [cd, ab], '')).toEqual([
      { name: 'Another County', localityCount: 1, ticked: false },
      { name: 'County C', localityCount: 4, ticked: true },
      { name: 'County D', localityCount: 2, ticked: false },
    ]);
    expect(countyPickerRows([cc], [cd, ab], 'd').map(r => r.name)).toEqual(['County D']);
  });
});
