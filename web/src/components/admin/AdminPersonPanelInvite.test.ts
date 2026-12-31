import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

// #673 (Q314; Q1: the open row's "+ Add role" is Admin → Roles' one picker): the invite step after a role is added.
describe('AdminPersonPanel: the invite step after + Add role', () => {
  const t = src('./AdminPersonPanel.tsx');
  test('offered after the save, for the role and place picked', () => {
    const save = t.slice(t.indexOf('const saveRole'), t.indexOf('const formView'));
    expect(save.indexOf("await adminWrite('/api/admin/roles'")).toBeLessThan(save.indexOf('invite.offer('));
    expect(save).toContain('invite.offer({ id, firstName: firstNameOf(name) }, picked.role, { entityId: picked.entityId });');
  });
  test('shown under the roles', () => {
    expect(t.indexOf('{invite.step && <InviteStep key={invite.step.key} cluster={cluster} step={invite.step} />}')).toBeGreaterThan(t.indexOf('{form && formView(form)}'));
  });
});
