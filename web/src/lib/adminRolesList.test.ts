import { describe, expect, test } from 'vitest';
import type { AdminPlace, RoleHolding } from './clusterNotebook';
import { placeFilterOptions, placesUnder, relist, roleFilterOptions, rolesLine } from './adminRolesList';

// Admin → Roles list (owner, 2026-12-12).
describe('roleFilterOptions', () => {
  test('All, each role held (by its label), No role', () => {
    expect(roleFilterOptions(['ATC-Collaborator', 'accompanier', 'contact'])).toEqual([
      { key: 'all', label: 'All roles' },
      { key: 'ATC-Collaborator', label: 'ATC collaborator' },
      { key: 'accompanier', label: 'Accompanying' },
      { key: 'contact', label: 'Contact' },
      { key: 'none', label: 'No role' },
    ]);
  });
});

describe('placeFilterOptions', () => {
  const p = (id: string, name: string, type: AdminPlace['type'], parentId: string | null): AdminPlace =>
    ({ id, name, type, parentId, parentName: null, inSrp: true });
  test('All, then each locality with its neighborhoods under it', () => {
    const places = [
      p('C', 'Testville', 'cluster', null),
      p('L1', 'Chapel Hill', 'locality', 'C'), p('S1', 'Maple Court setting', 'setting', 'L1'), p('N1', 'Maple Court', 'nucleus', 'S1'),
      p('N2', 'Maple Annex', 'nucleus', 'N1'),
      p('L2', 'Carrboro', 'locality', 'C'),
    ];
    expect(placeFilterOptions(places)).toEqual([
      { key: 'all', label: 'All places' },
      { key: 'L1', label: 'Chapel Hill' },
      { key: 'N1', label: ' Maple Court' },
      { key: 'N2', label: '  Maple Annex' },
      { key: 'L2', label: 'Carrboro' },
    ]);
  });
});

describe('rolesLine', () => {
  const h = (role: string, place: string | null): RoleHolding => ({ id: role + place, role, entity: place ? { id: place, name: place, type: 'nucleus' } : null, start: null });
  test('each role with where it is held; Administrator alone', () => {
    expect(rolesLine([h('accompanier', 'Maple Court'), h('Administrator', null)])).toEqual({ text: 'Accompanying at Maple Court · Administrator', more: 0 });
  });
  test('two, and how many more (shown on its own, so it is never cut off)', () => {
    expect(rolesLine([h('contact', 'A'), h('promoter', 'B'), h('member', 'C'), h('member', 'D')])).toEqual({ text: 'Contact at A · Promoting at B', more: 2 });
  });
  test('none', () => {
    expect(rolesLine([])).toEqual({ text: '', more: 0 });
  });
  // Review of #416: the reason they match comes first, never behind "+N".
  test('with a role filter, that role first; with a place filter, the one held there first', () => {
    const roles = [h('contact', 'A'), h('promoter', 'B'), h('member', 'C')];
    expect(rolesLine(roles, { role: 'member' }).text).toBe('Member at C · Contact at A');
    expect(rolesLine(roles, { places: new Set(['B']) }).text).toBe('Promoting at B · Contact at A');
    expect(rolesLine([...roles, h('member', 'B')], { role: 'member', places: new Set(['B']) }).text).toBe('Member at B · Member at C');
  });
});

describe('placesUnder', () => {
  test('a place and everything under it', () => {
    const p = (id: string, parentId: string | null) => ({ id, name: id, type: 'nucleus' as const, parentId, parentName: null, inSrp: true });
    expect([...placesUnder([p('C', null), p('L', 'C'), p('S', 'L'), p('N', 'S'), p('M', 'N'), p('X', 'C')], 'L')].sort()).toEqual(['L', 'M', 'N', 'S']);
  });
});

describe('relist', () => {
  test('a change while someone was open reads the list again, as many as were loaded; none, no read', () => {
    expect(relist(true, 60)).toEqual({ reread: true, limit: 60 });
    expect(relist(true, 3)).toEqual({ reread: true, limit: 25 });
    expect(relist(false, 60)).toEqual({ reread: false, limit: 25 });
  });
});
