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

// #673 (Q314): after Add, the invite step under the card (the role given, at this nucleus by name).
describe('ManageAccessCard: the invite step after Add', () => {
  test('offered only after the save, for the role and person just added', () => {
    const t = src('./ManageAccessCard.tsx');
    const run = t.slice(t.indexOf('async function runSave'), t.indexOf('function addPerson'));
    expect(run.indexOf("await sendJson('/api/workers'")).toBeLessThan(run.indexOf('return true;'));
    expect(t).toContain('if (await runSave(newRole, [...idsForRole(newRole), worker.id])) invite.offer({ id: worker.id, firstName: firstNameOf(worker.name) }, newRole, { nucleus });');
    expect(t).toContain('invite.offer({ id: p.id, firstName: firstNameOf(p.name) }, newRole, { nucleus });');
    expect(t).toContain('{invite.step && cluster && <InviteStep key={invite.step.key} cluster={cluster} step={invite.step} />}');
  });
  test('the section passes the cluster', () => {
    expect(src('./detail/ManageAccessSectionCard.tsx')).toContain('<ManageAccessCard nucleus={row.nucleus} cluster={row.cluster} />');
  });
});
