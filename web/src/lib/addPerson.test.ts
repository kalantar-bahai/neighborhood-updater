import { describe, expect, test } from 'vitest';
import { addScope, holdSave, keepStart, localityValue, placeOf, splitStartName, srpMissing } from './addPerson';

// Q195 (owner: yes, 2026-12-12).
describe('splitStartName', () => {
  test('the first word in First name, the rest in Family name', () => {
    expect(splitStartName('  Ana  Maria Lopez ')).toEqual({ firstName: 'Ana', familyName: 'Maria Lopez' });
    expect(splitStartName('Ana')).toEqual({ firstName: 'Ana', familyName: '' });
    expect(splitStartName('')).toEqual({ firstName: '', familyName: '' });
  });
});

// Classes, groups and study circles still need what SRP needs: family name, sex, a birthdate or an age, and a place.
describe('srpMissing', () => {
  const full = { sex: 'FEMALE' as const, ageMode: 'age' as const, birthdate: '', estAge: '9' };
  test('nothing missing', () => {
    expect(srpMissing(full, 'Cedar Walk')).toEqual({});
  });
  test('each missing one in words', () => {
    // Owner 2026-12-14: no family name needed (only a first name, age, sex and a place).
    expect(srpMissing({ ...full, sex: '', estAge: '' }, '')).toEqual({
      sex: 'Choose one', age: 'Enter a birthdate or an age', neighborhood: 'Choose a neighborhood',
    });
    expect(srpMissing({ ...full, ageMode: 'birthdate', birthdate: '2017-03-04', estAge: '' }, 'Cedar Walk')).toEqual({});
  });
});

// A locality offered under the neighborhoods (classes, groups, study circles): told apart from a nucleus name.
describe('placeOf', () => {
  test('a locality by its id; a neighborhood by its name; none', () => {
    expect(placeOf(localityValue('l1'))).toEqual({ moveToLocation: 'l1' });
    expect(placeOf('Cedar Walk')).toEqual({ moveToNucleus: 'Cedar Walk' });
    expect(placeOf(null)).toEqual({});
  });
});

// Coordinator's review of #412: a quick Save must not lose the starting neighborhood.
describe('keepStart', () => {
  test('kept while the choices are on their way, so a Save before they arrive still sends it', () => {
    expect(keepStart('Cedar Walk', 'Cedar Walk', null)).toBe('Cedar Walk');
  });
  test('kept when the choices failed to load: the server decides', () => {
    expect(keepStart('Cedar Walk', 'Cedar Walk', 'failed')).toBe('Cedar Walk');
  });
  test('a locality is kept, as it isn’t one of the neighborhoods listed (#538)', () => {
    expect(keepStart(localityValue('l1'), localityValue('l1'), [])).toBe('locality:l1');
  });
  test('dropped only when the loaded list really lacks it', () => {
    expect(keepStart('Example Network', 'Example Network', ['Cedar Walk'])).toBeNull();
    expect(keepStart('Cedar Walk', 'Cedar Walk', ['Cedar Walk'])).toBe('Cedar Walk');
  });
  test('a pick of the user\'s own is never touched', () => {
    expect(keepStart('Birch Row', 'Example Network', ['Cedar Walk'])).toBe('Birch Row');
    expect(keepStart(null, 'Cedar Walk', null)).toBeNull();
  });
});

// Review of #412: Save waits for the choices only while they are actually being read (editingHood: canMove and a
// cluster); someone whose template says canMove false is never held for good.
describe('holdSave', () => {
  test('held while the choices load for a starting neighborhood', () => {
    expect(holdSave(true, 'Cedar Walk', null)).toBe(true);
  });
  test('not held once they arrive or fail, without a starting neighborhood, or when none are read', () => {
    expect(holdSave(true, 'Cedar Walk', ['Cedar Walk'])).toBe(false);
    expect(holdSave(true, 'Cedar Walk', 'failed')).toBe(false);
    expect(holdSave(true, null, null)).toBe(false);
    expect(holdSave(false, 'Cedar Walk', null)).toBe(false);
  });
});

// Q201: Add person where the user may create a person in the cluster, or (by a role on a neighborhood) into this one.
describe('addScope', () => {
  const nuclei = [
    { name: 'Birchfield', nucleusType: 'Neighborhood', cluster: 'Test Cluster', individual: true },
    { name: 'Alder Row', nucleusType: 'Neighborhood', cluster: 'Test Cluster', individual: true },
    { name: 'East Side', nucleusType: 'Network', cluster: 'Test Cluster', individual: true },
    { name: 'Cedar Hollow', nucleusType: 'Neighborhood', cluster: 'Test Cluster', individual: false },
    { name: 'Far Away', nucleusType: 'Neighborhood', cluster: 'Other Cluster', individual: true },
  ];
  test('a cluster-level user: the cluster, any place, as now', () => {
    expect(addScope('Test Cluster', true, 'Cedar Hollow', [])).toEqual({ cluster: 'Test Cluster', only: null });
  });
  test('by neighborhood: their Neighborhoods in this cluster, by name', () => {
    expect(addScope('Test Cluster', false, 'Birchfield', nuclei)).toEqual({ cluster: 'Test Cluster', only: ['Alder Row', 'Birchfield'] });
    // A Network over their neighborhoods is in scope; it is no place itself.
    expect(addScope('Test Cluster', false, 'East Side', nuclei)).toEqual({ cluster: 'Test Cluster', only: ['Alder Row', 'Birchfield'] });
  });
  test('not here, not by cluster, or nowhere to put them: nothing offered', () => {
    expect(addScope('Test Cluster', false, 'Cedar Hollow', nuclei)).toBeNull();
    expect(addScope('Test Cluster', false, null, nuclei)).toBeNull();
    expect(addScope(null, true, 'Birchfield', nuclei)).toBeNull();
    expect(addScope('Test Cluster', false, 'East Side', nuclei.filter(n => n.nucleusType !== 'Neighborhood'))).toBeNull();
  });
});
