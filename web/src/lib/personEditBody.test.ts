import { describe, expect, it } from 'vitest';
import { parsePatch } from './personEditBody';

describe('parsePatch', () => {
  it('keeps a valid patch, explicit nulls included', () => {
    const patch = {
      firstName: 'Ada', familyName: null, sex: 'FEMALE', estimatedBirthYear: 1990, address: null,
      phones: ['919-555-0100'], emails: [], devotionalHost: null,
    };
    expect(parsePatch(patch)).toEqual(patch);
    expect(parsePatch({ birthdate: '1990-04-02', devotionalHost: 'CO_HOST' })).toEqual({ birthdate: '1990-04-02', devotionalHost: 'CO_HOST' });
  });
  it('refuses anything that is not a patch', () => {
    expect(parsePatch(null)).toEqual({ error: 'Nothing to save' });
    expect(parsePatch([])).toEqual({ error: 'Nothing to save' });
    expect(parsePatch({})).toEqual({ error: 'Nothing to save' });
  });
  it('refuses unknown fields and wrong types', () => {
    expect(parsePatch({ nickname: 'x' })).toEqual({ error: 'Unknown field: nickname' });
    expect(parsePatch({ toString: 'x' })).toEqual({ error: 'Unknown field: toString' });
    expect(parsePatch({ phones: 'x' })).toEqual({ error: 'Wrong value for phones' });
    expect(parsePatch({ emails: [1] })).toEqual({ error: 'Wrong value for emails' });
    expect(parsePatch({ estimatedBirthYear: '1990' })).toEqual({ error: 'Wrong value for estimatedBirthYear' });
    expect(parsePatch({ estimatedBirthYear: 1990.5 })).toEqual({ error: 'Wrong value for estimatedBirthYear' });
    expect(parsePatch({ sex: 'OTHER' })).toEqual({ error: 'Wrong value for sex' });
    expect(parsePatch({ devotionalHost: 'YES' })).toEqual({ error: 'Wrong value for devotionalHost' });
    expect(parsePatch({ birthdate: '2 April 1990' })).toEqual({ error: 'Wrong value for birthdate' });
  });
  it('refuses nulls the server does not allow', () => {
    for (const key of ['firstName', 'sex', 'birthdate', 'estimatedBirthYear', 'phones', 'emails']) {
      expect(parsePatch({ [key]: null })).toEqual({ error: `Wrong value for ${key}` });
    }
  });
  it('refuses a birthdate and an estimated year together', () => {
    expect(parsePatch({ birthdate: '1990-04-02', estimatedBirthYear: 1990 })).toEqual({ error: 'Give a birthdate or an estimated birth year, not both' });
  });
});
