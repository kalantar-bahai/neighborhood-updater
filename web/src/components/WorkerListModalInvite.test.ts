import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

// #673 (Q314): the Accompanying, Contact and ABM-Assistant lists (and the others: InviteStep shows nothing for a role
// without access) offer the invite step once someone is added and saved.
describe('WorkerListModal: the invite step after an add', () => {
  const t = src('./WorkerListModal.tsx');
  test('offered after the save, at the nucleus by name or the place by id', () => {
    expect(t).toContain('const offerInvite = (w: { id: string; name: string }) => invite.offer({ id: w.id, firstName: firstNameOf(w.name) }, role, nucleus !== null ? { nucleus } : { entityId: (owner as { place: string }).place });');
    expect(t).toContain('if (await saveWorkers(single ? [worker.id] : [...list.map(w => w.id), worker.id])) offerInvite(worker);');
    expect(t).toMatch(/if \(!\(await saveWorkers\(single \? \[p\.id\][^\n]*\n[\s\S]*?return;\n    \}\n    offerInvite\(worker\);/);
  });
  test('shown at the bottom of the list, in the cluster given or the place\'s', () => {
    expect(t).toContain("const stepCluster = cluster ?? ('cluster' in owner ? owner.cluster : '');");
    expect(t.indexOf('{invite.step && stepCluster && <InviteStep')).toBeGreaterThan(t.indexOf('{error && <div'));
  });
  test('the nucleus page passes its cluster to every list', () => {
    const d = src('./DetailView.tsx');
    const lists = d.split('<WorkerListModal').slice(1);
    expect(lists.length).toBe(5);
    for (const l of lists) expect(l.slice(0, l.indexOf('/>'))).toContain('cluster={row.cluster}');
  });
});
