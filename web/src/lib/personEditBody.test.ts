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
  it('checks a contacts list', () => {
    const contacts = [{ id: 'c1', relationship: 'MOTHER', name: 'Ada Example', phone: null, email: null }, { id: null, relationship: 'OTHER', name: null, phone: '919-555-0100', email: null }];
    expect(parsePatch({ contacts })).toEqual({ contacts });
    expect(parsePatch({ contacts: [] })).toEqual({ contacts: [] });
    expect(parsePatch({ contacts: null })).toEqual({ error: 'Wrong value for contacts' });
    expect(parsePatch({ contacts: [{ ...contacts[0], relationship: 'AUNT' }] })).toEqual({ error: 'Wrong value for contacts' });
    expect(parsePatch({ contacts: [{ ...contacts[0], name: 3 }] })).toEqual({ error: 'Wrong value for contacts' });
    expect(parsePatch({ contacts: [{ ...contacts[0], extra: 'x' }] })).toEqual({ error: 'Wrong value for contacts' });
  });
});

describe('parsePatch: items', () => {
  it('accepts entries by year (cluster-notebook #206), with or without an age category, and an empty list', () => {
    const entries = [{ year: 2026, program: 'p1', name: 'Oak', session: 2, ageCategory: 'YOUTH' }, { year: 2025, program: 'p2', name: null, session: null }];
    expect(parsePatch({ items: [{ definitionId: 'd1', entries }] })).toEqual({ items: [{ definitionId: 'd1', entries }] });
    expect(parsePatch({ items: [{ definitionId: 'd1', entries: [] }] })).toEqual({ items: [{ definitionId: 'd1', entries: [] }] });
  });
  it('refuses entries of the wrong shape', () => {
    for (const entries of [null, 'x', [{ year: '2026', program: 'p1' }], [{ year: 2026 }], [{ year: 2026, program: 'p1', session: '2' }],
      [{ year: 2026, program: 'p1', ageCategory: 'ELDER' }], [{ year: 2026, program: 'p1', other: 1 }]]) {
      expect(parsePatch({ items: [{ definitionId: 'd1', entries }] })).toEqual({ error: 'Wrong value for items' });
    }
  });
  it('accepts new options from a tag picker (cluster-notebook #211) as a list of labels', () => {
    const item = { definitionId: 'd1', values: [], newOptions: ['Tagalog'] };
    expect(parsePatch({ items: [item] })).toEqual({ items: [item] });
    for (const newOptions of [null, 'Tagalog', [1]]) {
      expect(parsePatch({ items: [{ definitionId: 'd1', newOptions }] })).toEqual({ error: 'Wrong value for items' });
    }
  });
  it('accepts changed items', () => {
    const items = [{ definitionId: 'd1', value: 'x' }, { definitionId: 'd2', value: null }, { definitionId: 'd3', values: ['a'] }, { definitionId: 'd4', values: null }];
    expect(parsePatch({ items })).toEqual({ items });
  });
  it('refuses a malformed item', () => {
    expect(parsePatch({ items: 'x' })).toEqual({ error: 'Wrong value for items' });
    expect(parsePatch({ items: [] })).toEqual({ error: 'Wrong value for items' });
    expect(parsePatch({ items: [{ value: 'x' }] })).toEqual({ error: 'Wrong value for items' });
    expect(parsePatch({ items: [{ definitionId: 'd1', value: 1 }] })).toEqual({ error: 'Wrong value for items' });
    expect(parsePatch({ items: [{ definitionId: 'd1', values: [1] }] })).toEqual({ error: 'Wrong value for items' });
    expect(parsePatch({ items: [{ definitionId: 'd1', other: 'x' }] })).toEqual({ error: 'Wrong value for items' });
  });
});
