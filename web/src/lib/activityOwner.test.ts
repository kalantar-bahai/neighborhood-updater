import { describe, expect, it } from 'vitest';
import { ownerBody, ownerName, ownerNucleus, ownerParam } from './activityOwner';

describe('whose page an activity screen is on (#538)', () => {
  const nucleus = { nucleus: 'Maple & Oak' };
  const place = { place: 'l1', name: 'Sampleton', cluster: 'NC-1 Example' };
  it('is asked for and sent by name for a nucleus, by id for a place', () => {
    expect(ownerParam(nucleus)).toBe('nucleus=Maple%20%26%20Oak');
    expect(ownerParam(place)).toBe('place=l1');
    expect(ownerBody(nucleus)).toEqual({ nucleus: 'Maple & Oak' });
    expect(ownerBody(place)).toEqual({ place: 'l1' });
  });
  it('is named as the page is, and reads details at the nucleus only', () => {
    expect(ownerName(place)).toBe('Sampleton');
    expect(ownerNucleus(nucleus)).toBe('Maple & Oak');
    expect(ownerNucleus(place)).toBeNull();
  });
});
