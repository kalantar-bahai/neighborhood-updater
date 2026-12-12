import { describe, expect, test } from 'vitest';
import { parseNewPerson, placeFor } from './newActivityPerson';

const place = (type: string, locality: string | null) => ({ id: 'p1', name: 'x', type, locality, cluster: 'c', localityId: null, homeNucleus: null });

describe('placeFor', () => {
  // Confirmed with cluster-notebook 2026-12-03: SRP needs a locality; a neighbourhood's own setting or a locality counts.
  test("the nucleus's own place when it has a locality", () => {
    expect(placeFor(place('SETTING', 'Chapel Hill') as never)).toEqual({ kind: 'here', locationId: 'p1' });
    expect(placeFor(place('LOCALITY', 'Carrboro') as never)).toEqual({ kind: 'here', locationId: 'p1' });
  });

  test('an Area, or a nucleus at the cluster, asks which locality', () => {
    expect(placeFor(place('CLUSTER', null) as never)).toEqual({ kind: 'ask' });
    expect(placeFor(null)).toEqual({ kind: 'ask' });
  });
});

describe('parseNewPerson', () => {
  const body = { nucleus: 'Maple Court', firstName: ' Gil ', familyName: 'Example', sex: 'MALE', estimatedBirthYear: 2017 };

  test('first and family name, sex, and a birthdate or an estimated year; a locality when asked', () => {
    expect(parseNewPerson(body)).toEqual({ ok: true, value: { nucleus: 'Maple Court', firstName: 'Gil', familyName: 'Example', sex: 'MALE', birth: { estimatedBirthYear: 2017 }, localityId: null } });
    expect(parseNewPerson({ ...body, estimatedBirthYear: undefined, birthdate: '2017-05-01', localityId: 'l1' })).toEqual({
      ok: true, value: { nucleus: 'Maple Court', firstName: 'Gil', familyName: 'Example', sex: 'MALE', birth: { birthdate: '2017-05-01' }, localityId: 'l1' },
    });
  });

  test('says what is missing, in plain words', () => {
    expect(parseNewPerson({ ...body, familyName: ' ' })).toEqual({ ok: false, error: 'Enter a family name.' });
    expect(parseNewPerson({ ...body, sex: 'X' })).toEqual({ ok: false, error: 'Choose female or male.' });
    expect(parseNewPerson({ ...body, estimatedBirthYear: undefined })).toEqual({ ok: false, error: 'Enter a birthdate or an estimated age.' });
    expect(parseNewPerson({ ...body, estimatedBirthYear: 1800 })).toEqual({ ok: false, error: 'Enter a birthdate or an estimated age.' });
    expect(parseNewPerson({ ...body, birthdate: '2017-05-01' })).toEqual({ ok: false, error: 'Give a birthdate or an estimated age, not both.' });
    expect(parseNewPerson({ ...body, firstName: '' })).toEqual({ ok: false, error: 'Enter a first name.' });
  });
});
