import { describe, expect, test } from 'vitest';
import { afterAddPick } from './addPick';

// Q208 (owner 2026-12-14): after + Add on a nucleus's People card, no false second step.
const home = { nucleus: 'Cedar Walk', isHome: true };
const network = { nucleus: 'Book Club', isHome: false };
const can = { resident: true, member: true };

describe('afterAddPick', () => {
  test('1. made in the form with this neighborhood: no second screen', () => {
    expect(afterAddPick({ made: true, homeNucleus: 'Cedar Walk' }, home, can)).toEqual({ kind: 'done' });
  });
  test('2. made on a nucleus that is not a home: the second screen, Member ticked', () => {
    expect(afterAddPick({ made: true, homeNucleus: null }, network, can)).toEqual({ kind: 'edit', isResident: false, resident: false, roles: ['member'] });
    expect(afterAddPick({ made: true, homeNucleus: 'Cedar Walk' }, network, can)).toEqual({ kind: 'edit', isResident: false, resident: false, roles: ['member'] });
  });
  test('3. someone with no neighborhood, on a home nucleus: Resident ticked (the move and its question as today)', () => {
    expect(afterAddPick({ made: false, homeNucleus: null }, home, can)).toEqual({ kind: 'edit', isResident: false, resident: true, roles: [] });
  });
  test('4. someone who lives in another neighborhood: nothing ticked', () => {
    expect(afterAddPick({ made: false, homeNucleus: 'Maple Court' }, home, can)).toEqual({ kind: 'edit', isResident: false, resident: false, roles: [] });
  });
  test('5. made with another neighborhood chosen: nothing ticked; with none: as 3', () => {
    expect(afterAddPick({ made: true, homeNucleus: 'Maple Court' }, home, can)).toEqual({ kind: 'edit', isResident: false, resident: false, roles: [] });
    expect(afterAddPick({ made: true, homeNucleus: null }, home, can)).toEqual({ kind: 'edit', isResident: false, resident: true, roles: [] });
  });
  test('6. picked under "Already here?": by where they really live', () => {
    // Already lives here (their row wasn't loaded yet): resident already, nothing to move.
    expect(afterAddPick({ made: false, homeNucleus: 'Cedar Walk' }, home, can)).toEqual({ kind: 'edit', isResident: true, resident: true, roles: [] });
    expect(afterAddPick({ made: false, homeNucleus: 'Maple Court' }, home, can)).toEqual({ kind: 'edit', isResident: false, resident: false, roles: [] });
  });
  test('7. a box is ticked only where the user could tick it', () => {
    expect(afterAddPick({ made: false, homeNucleus: null }, home, { resident: false, member: true })).toEqual({ kind: 'edit', isResident: false, resident: false, roles: [] });
    expect(afterAddPick({ made: true, homeNucleus: null }, network, { resident: true, member: false })).toEqual({ kind: 'edit', isResident: false, resident: false, roles: [] });
  });
});
