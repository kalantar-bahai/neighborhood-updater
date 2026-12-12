import { describe, expect, it } from 'vitest';
import { personHit } from './personSearch';

const ind = { id: 'p1', firstName: 'Ada', middleNames: null, familyName: 'Example', nickname: null, place: null, placeSync: null, inSrp: true };

describe('personHit (#220)', () => {
  it('names the person and their nucleus', () => {
    expect(personHit({ individual: ind, homeNucleus: { id: 'n1', name: 'Maple Court' } })).toEqual({ id: 'p1', name: 'Ada Example', where: 'Maple Court', nucleus: 'Maple Court', archived: false, inSrp: true });
  });
  it('says "no nucleus" for someone in none', () => {
    expect(personHit({ individual: ind, homeNucleus: null })).toEqual({ id: 'p1', name: 'Ada Example', where: 'no nucleus', nucleus: null, archived: false, inSrp: true });
  });
  it('carries whether SRP has them, for the dot after the name (#371)', () => {
    expect(personHit({ individual: { ...ind, inSrp: false }, homeNucleus: null }).inSrp).toBe(false);
  });
  it('marks an archived person (Q174)', () => {
    expect(personHit({ individual: { ...ind, archivedAt: '2026-12-08T10:00:00Z' }, homeNucleus: null }).archived).toBe(true);
  });
});
