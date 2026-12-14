import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { picked } from './people/AddPersonButton';
import type { PersonDetails } from '@/lib/clusterNotebook';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const card = src('./PeopleCard.tsx');
const onPick = card.slice(card.indexOf('onPick={p => {'), card.indexOf('{editing?.isNew && ('));

// Q208 (owner 2026-12-14): + Add on a nucleus's People card follows where the person lives (rules: lib/addPick.test.ts).
describe('People card + Add', () => {
  test('the form says whether it made the person, and where they live', () => {
    const d = { individual: { id: 'n1', firstName: 'Nia', familyName: 'Newperson', middleNames: null, nickname: null, inSrp: false }, homeNucleus: { name: 'Cedar Walk' } } as unknown as PersonDetails;
    expect(picked.made(d)).toMatchObject({ id: 'n1', nucleus: 'Cedar Walk', made: true });
    expect(picked.existing({ id: 'm1', name: 'Fern', where: 'Chapel Hill', inSrp: true, nucleus: null })).toMatchObject({ nucleus: null, made: false });
    expect(src('./PersonSearch.tsx')).toContain('homeNucleus: p.nucleus, inSrp: p.inSrp, made: p.made });');
  });
  test('6. someone already listed here opens their row; anyone else goes by afterAddPick, never a hard-coded false', () => {
    expect(onPick).toContain('if (existing) { startEdit({ ...fromRow(existing), unhideFirst: existing.hidden, viaAdd: existing.hidden }); return; }');
    expect(onPick).toContain('const step = afterAddPick({ made: Boolean(p.made), homeNucleus: p.homeNucleus }, { nucleus, isHome },');
    expect(onPick).toContain('startEdit({ ...fresh, isResident: step.isResident }, { resident: step.resident, roles: step.roles });');
  });
  test('1. made here: no second screen; the list and the page counts are read again, and they are shown', () => {
    const done = onPick.slice(onPick.indexOf("if (step.kind === 'done') {"), onPick.indexOf('startEdit({ ...fresh'));
    for (const s of ['reveal.current = p.id;', 'setAdding(false);', 'setReloads(n => n + 1);', 'onPeopleChanged();']) expect(done).toContain(s);
    expect(done).not.toContain('startEdit');
  });
  test('7. a box is pre-ticked only where the user could tick it', () => {
    expect(onPick).toContain("{ resident: residentEnabled(fresh), member: !isHome && canEditRole(permissions, 'member') });");
  });
  test('7. closing their second screen, even with Cancel, reads the list again for someone just made', () => {
    const close = card.slice(card.indexOf('function close() {'), card.indexOf('// Closing the open person by its name'));
    expect(close).toContain('if (editing?.made) setReloads(n => n + 1);');
    expect(onPick).toContain('made: p.made };');
  });
});
