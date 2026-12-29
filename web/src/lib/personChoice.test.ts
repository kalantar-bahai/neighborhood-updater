import { describe, expect, it } from 'vitest';
import { personChoiceLines } from './personChoice';

describe('personChoiceLines (one layout for every person picker)', () => {
  it('name with the age category, then the address', () => {
    expect(personChoiceLines({ name: 'Ada Example', ageCategory: 'ADULT', address: '12 Example Lane', place: 'XX-001 Cluster A › Locality B' }))
      .toEqual({ first: 'Ada Example (Adult)', age: 'Adult', second: '12 Example Lane' });
  });
  it('the current place when the address is unknown or not to be shown', () => {
    expect(personChoiceLines({ name: 'Ben Example', ageCategory: 'JUNIOR_YOUTH', address: null, place: 'XX-001 Cluster A › Locality A' }))
      .toEqual({ first: 'Ben Example (Junior Youth)', age: 'Junior Youth', second: 'XX-001 Cluster A › Locality A' });
    expect(personChoiceLines({ name: 'Ben Example', ageCategory: null, address: '  ', place: '' }))
      .toEqual({ first: 'Ben Example', age: null, second: null });
  });
  it('no age category, no brackets', () => {
    expect(personChoiceLines({ name: 'Cara Example', ageCategory: null, address: null, place: 'XX-001 Cluster A' }).first).toBe('Cara Example');
  });
});
