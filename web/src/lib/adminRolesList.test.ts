import { describe, expect, test } from 'vitest';
import type { AdminPlace, RoleHolding } from './clusterNotebook';
import { placeFilterOptions, roleFilterOptions, rolesLine } from './adminRolesList';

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
    expect(rolesLine([h('accompanier', 'Maple Court'), h('Administrator', null)])).toBe('Accompanying at Maple Court · Administrator');
  });
  test('two, then +N', () => {
    expect(rolesLine([h('contact', 'A'), h('promoter', 'B'), h('member', 'C'), h('member', 'D')])).toBe('Contact at A · Promoting at B · +2');
  });
  test('none', () => {
    expect(rolesLine([])).toBe('');
  });
});
