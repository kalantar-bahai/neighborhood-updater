import { describe, expect, test } from 'vitest';
import { holdSave, keepStart, localityValue, placeOf, splitStartName, srpMissing } from './addPerson';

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
  const full = { familyName: 'Lopez', sex: 'FEMALE' as const, ageMode: 'age' as const, birthdate: '', estAge: '9' };
  test('nothing missing', () => {
    expect(srpMissing(full, 'Cedar Walk')).toEqual({});
  });
  test('each missing one in words', () => {
    expect(srpMissing({ ...full, familyName: ' ', sex: '', estAge: '' }, '')).toEqual({
      familyName: 'Enter a family name', sex: 'Choose one', age: 'Enter a birthdate or an age', neighborhood: 'Choose a neighborhood',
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
