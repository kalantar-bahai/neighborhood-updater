import { describe, expect, it } from 'vitest';
import { areaChoiceBody, ownerBody, ownerName, ownerNucleus, ownerParam } from './activityOwner';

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

// #550: a new activity on an Area's page goes into a nucleus it includes, else (a locality Area) the Area itself, which
// cluster-notebook puts at its locality; a cluster Area needs a nucleus or a locality chosen (AREA_NEEDS_PLACE).
describe('areaChoiceBody', () => {
  const area = { nucleus: 'North Side' };
  it('a chosen nucleus is the activity\'s nucleus; a chosen locality its place', () => {
    expect(areaChoiceBody('nucleus:Alder - N', area, false)).toEqual({ nucleus: 'Alder - N' });
    expect(areaChoiceBody('locality:L1', area, true)).toEqual({ place: 'L1' });
  });
  it('no choice: the Area on a locality Area, none on a cluster Area', () => {
    expect(areaChoiceBody('', area, false)).toEqual({ nucleus: 'North Side' });
    expect(areaChoiceBody('', area, true)).toBeNull();
  });
});
