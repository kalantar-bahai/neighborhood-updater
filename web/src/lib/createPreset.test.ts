import { describe, expect, test } from 'vitest';
import type { NucleusSummary } from '@/types';
import type { LocalityOption } from './clusterNotebook';
import { canCreateNucleus, childPreset, createPlace, newNucleusTypes, formLocality, localityIdOf, localityPreset, presetLocalityId } from './createPreset';

const row = (id: string, nucleus: string, cluster: string, locality: string, localityId = ''): NucleusSummary =>
  ({ id, nucleus, cluster, locality, localityId, parentNucleus: '' } as NucleusSummary);
const loc = (id: string, name: string): LocalityOption => ({ id, name, settings: [] });

describe('childPreset', () => {
  // #550: nothing may be a child of an Area, so no "+ Add" under one (cluster-notebook refuses PARENT_IS_AREA).
  test('none under an Area', () => {
    expect(childPreset([{ ...row('a-1', 'North Area', 'Orange', 'Locality A'), nucleusType: 'Area' }], 'North Area')).toBeNull();
  });
  const rows = [row('n-1', 'Elm Park', 'Orange', 'Locality A'), row('n-2', 'Oak Net', 'Orange', '')];
  test("cluster, the parent's locality, and the parent with its id", () => {
    expect(childPreset(rows, 'Elm Park')).toEqual({ cluster: 'Orange', locality: 'Locality A', parent: 'Elm Park', parentId: 'n-1' });
  });
  test("carries the parent's locality id, so the form needn't wait for the list", () => {
    const withId = [row('n-1', 'Elm Park', 'Orange', 'Locality A', 'loc-1')];
    expect(childPreset(withId, 'Elm Park')).toEqual({ cluster: 'Orange', locality: 'Locality A', localityId: 'loc-1', parent: 'Elm Park', parentId: 'n-1' });
  });
  test('a parent with no locality leaves the locality to the user', () => {
    expect(childPreset(rows, 'Oak Net')).toEqual({ cluster: 'Orange', parent: 'Oak Net', parentId: 'n-2' });
  });
  test('an unknown parent', () => {
    expect(childPreset(rows, 'Nowhere')).toBeNull();
  });
});

describe('presetLocalityId', () => {
  const locs = [loc('1', 'Locality A'), loc('2', 'Hollyfield'), loc('3', 'Twin'), loc('4', 'Twin')];
  test('one match: its id', () => {
    expect(presetLocalityId(locs, 'Locality A')).toBe('1');
  });
  test('no match, or two with that name: none, so the user picks', () => {
    expect(presetLocalityId(locs, 'Elmwood')).toBe('');
    expect(presetLocalityId(locs, 'Twin')).toBe('');
  });
  test('no locality asked for', () => {
    expect(presetLocalityId(locs, undefined)).toBe('');
  });
});

describe('localityIdOf', () => {
  test("a Setting's Locality, a Locality itself, otherwise none", () => {
    expect(localityIdOf({ type: 'SETTING', id: 's-1', localityId: 'loc-1' })).toBe('loc-1');
    expect(localityIdOf({ type: 'LOCALITY', id: 'loc-2', localityId: null })).toBe('loc-2');
    expect(localityIdOf({ type: 'CLUSTER', id: 'c-1', localityId: null })).toBe('');
    expect(localityIdOf(null)).toBe('');
    expect(localityIdOf(undefined)).toBe('');
  });
});

describe('localityPreset', () => {
  const rows = [
    row('n-1', 'Elm Park', 'Orange', 'Locality A', 'loc-1'), row('n-2', 'Oak Row', 'Orange', 'Locality A', 'loc-1'),
    row('n-3', 'Twin A', 'Orange', 'Twin', 'loc-3'), row('n-4', 'Twin B', 'Orange', 'Twin', 'loc-4'),
    row('n-5', 'Bare', 'Orange', 'Hollyfield', ''), row('n-6', 'Far', 'Lemon', 'Locality A', 'loc-9'),
  ];
  test("the locality's id when its nuclei in that cluster agree on one", () => {
    expect(localityPreset(rows, 'Orange', 'Locality A')).toEqual({ cluster: 'Orange', locality: 'Locality A', localityId: 'loc-1' });
  });
  test('two localities with one name, or no id known: no id, so the form loads the list as before', () => {
    expect(localityPreset(rows, 'Orange', 'Twin')).toEqual({ cluster: 'Orange', locality: 'Twin' });
    expect(localityPreset(rows, 'Orange', 'Hollyfield')).toEqual({ cluster: 'Orange', locality: 'Hollyfield' });
  });
});

describe('formLocality', () => {
  const locs = [loc('loc-1', 'Locality A'), loc('loc-2', 'Locality B')];
  test("a preset with an id shows its locality at once, before the list arrives", () => {
    const preset = { cluster: 'Orange', locality: 'Locality A', localityId: 'loc-1' };
    expect(formLocality(preset, [], 'loc-1')).toEqual({ name: 'Locality A', fixed: true });
    expect(formLocality(preset, locs, 'loc-1')).toEqual({ name: 'Locality A', fixed: true });
  });
  test('a preset name without an id is fixed once the list picks it, as before', () => {
    const preset = { cluster: 'Orange', locality: 'Locality A' };
    expect(formLocality(preset, [], '')).toEqual({ name: '', fixed: false });
    expect(formLocality(preset, locs, 'loc-1')).toEqual({ name: 'Locality A', fixed: true });
  });
  test('no preset locality: whatever the user picks, never fixed', () => {
    expect(formLocality({ cluster: 'Orange' }, locs, 'loc-2')).toEqual({ name: 'Locality B', fixed: false });
    expect(formLocality(undefined, locs, '')).toEqual({ name: '', fixed: false });
  });
});

describe('canCreateNucleus', () => {
  const ready = { name: 'Elm Park', cluster: 'Orange', locality: 'Locality A', creating: false, createInSrp: false, clash: null, namesChecked: false };
  test("doesn't wait for the list unless creating in SRP", () => {
    expect(canCreateNucleus(ready)).toBe(true);
    expect(canCreateNucleus({ ...ready, createInSrp: true })).toBe(false);
    expect(canCreateNucleus({ ...ready, createInSrp: true, namesChecked: true })).toBe(true);
    expect(canCreateNucleus({ ...ready, createInSrp: true, namesChecked: true, clash: 'Elm Park' })).toBe(false);
  });
  test('a Network or Population needs no locality (it may sit at the cluster)', () => {
    expect(canCreateNucleus({ ...ready, locality: '', nucleusType: 'Network' })).toBe(true);
    expect(canCreateNucleus({ ...ready, locality: '', nucleusType: 'Neighborhood' })).toBe(false);
  });
  test('needs a name, a cluster and a locality, and not already creating', () => {
    expect(canCreateNucleus({ ...ready, name: '  ' })).toBe(false);
    expect(canCreateNucleus({ ...ready, cluster: '' })).toBe(false);
    expect(canCreateNucleus({ ...ready, locality: '' })).toBe(false);
    expect(canCreateNucleus({ ...ready, creating: true })).toBe(false);
  });
});

describe('newNucleusTypes (#199)', () => {
  test("Area from the cluster's, a locality's (Q202) and Home's top \"+ Add\", never from a parent", () => {
    expect(newNucleusTypes({ cluster: 'Orange' })).toEqual(['Neighborhood', 'Network', 'Population', 'Area']);
    expect(newNucleusTypes({ cluster: 'Orange', locality: 'Locality A' })).toEqual(['Neighborhood', 'Network', 'Population', 'Area']);
    expect(newNucleusTypes({ cluster: 'Orange', parent: 'Elm Park', parentId: 'n-1' })).toEqual(['Neighborhood', 'Network', 'Population']);
    // Home's top "+ Add" (no preset): the form picks a cluster, and an Area sits at it (owner, 2026-12-13).
    expect(newNucleusTypes(undefined)).toEqual(['Neighborhood', 'Network', 'Population', 'Area']);
  });
});

describe('createPlace', () => {
  const chosen = { locality: 'Locality A', localityId: 'loc-1' };
  test('a Neighborhood goes to its chosen locality', () => {
    expect(createPlace({ ...chosen, nucleusType: 'Neighborhood', localityFixed: false })).toEqual(chosen);
  });
  test('an Area chosen after a locality sits at the cluster: no locality is sent', () => {
    expect(createPlace({ ...chosen, nucleusType: 'Area', localityFixed: false })).toEqual({ locality: '', localityId: '' });
  });
  test("an Area from a locality bar sits at that locality (Q202)", () => {
    expect(createPlace({ ...chosen, nucleusType: 'Area', localityFixed: true })).toEqual(chosen);
  });
  test("a Network or Population from a locality bar stays at that locality", () => {
    expect(createPlace({ ...chosen, nucleusType: 'Network', localityFixed: true })).toEqual(chosen);
    expect(createPlace({ ...chosen, nucleusType: 'Population', localityFixed: false })).toEqual({ locality: '', localityId: '' });
  });
});
