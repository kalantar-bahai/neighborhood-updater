import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

// #673 (Q314): Manage access offers every role the viewer may give at the nucleus, named as everywhere else.
describe('ManageAccessCard', () => {
  test('offers every role /api/roles gives, none left out', () => {
    const t = src('./ManageAccessCard.tsx');
    expect(t).not.toMatch(/manageAccessRoles|MANAGE_ACCESS_EXCLUDED_ROLES/);
    expect(t).toContain('(data.roles ?? []).map(r => r.role)');
  });

  test('roles read as their labels, in the list and the picker', () => {
    const t = src('./ManageAccessCard.tsx');
    expect(t).toContain('{roleLabel(r).label}</option>');
    expect(t).toContain('{roleLabel(entry.role).label}</td>');
  });
});
