import { describe, expect, test } from 'vitest';
import { localityValue, placeOf, splitStartName, srpMissing } from './addPerson';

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
