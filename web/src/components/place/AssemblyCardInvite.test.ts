import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

// #673 (Q314): a new Assembly member holds LSA at the locality; the invite step follows the save.
describe('AssemblyCard: the invite step for a new member', () => {
  const t = src('./AssemblyCard.tsx');
  test('only someone who was not a member, after the save, LSA at this locality', () => {
    expect(t).toContain("const joining = 'individualId' in body && (body as { action?: string }).action === 'member' && !assembly.members.some(m => m.id === (body as { individualId: string }).individualId);");
    const send = t.slice(t.indexOf('async function send'), t.indexOf('return (', t.indexOf('async function send')));
    expect(send.indexOf("await sendJson('/api/place/assembly'")).toBeLessThan(send.indexOf('invite.offer('));
    expect(send).toContain("invite.offer({ id: who.id, firstName: firstNameOf(who.name) }, 'LSA', { entityId: placeId });");
  });
  test('shown under + Add a member, in the place\'s cluster', () => {
    expect(t).toContain('{invite.step && <InviteStep key={invite.step.key} cluster={cluster} step={invite.step} />}');
    expect(src('../PlaceView.tsx')).toContain('<AssemblyCard placeId={place.id} placeName={place.name} cluster={place.cluster.name}');
  });
});
