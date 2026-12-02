import { describe, expect, it } from 'vitest';
import { personHit } from './personSearch';

const ind = { id: 'p1', firstName: 'Ada', middleNames: null, familyName: 'Example', nickname: null, place: null, placeSync: null, inSrp: true };

describe('personHit (#220)', () => {
  it('names the person and their nucleus', () => {
    expect(personHit({ individual: ind, homeNucleus: { id: 'n1', name: 'Maple Court' } })).toEqual({ id: 'p1', name: 'Ada Example', where: 'Maple Court', nucleus: 'Maple Court' });
  });
  it('says "no nucleus" for someone in none', () => {
    expect(personHit({ individual: ind, homeNucleus: null })).toEqual({ id: 'p1', name: 'Ada Example', where: 'no nucleus', nucleus: null });
  });
});
