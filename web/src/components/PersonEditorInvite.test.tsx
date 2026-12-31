import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PermissionSet } from '@/lib/clusterNotebook';
import { PersonEditor } from './people/PersonEditor';
import type { Editing } from './people/shared';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const perms = { canWrite: true, canAssignRoles: true, assignableRoles: ['accompanier', 'promoter'] } as unknown as PermissionSet;
const e: Editing = { id: 'p1', name: 'Jane Example', roles: ['accompanier'], isResident: false, isNew: false, placePath: 'Testville > Oak Row', homeNucleus: null, unhideFirst: false };

// #673 (owner Q314; coordinator Q3): the invite step sits under the whole tick list, so nothing moves under the finger.
describe('People card: the invite step after a tick', () => {
  test('rendered after the last tick, never between ticks', () => {
    const html = renderToStaticMarkup(
      <PersonEditor e={e} isHome={false} permissions={perms} roles={['accompanier', 'promoter']} residentEnabled={false} resident={false}
        ticked={['accompanier']} setResident={() => {}} setTicked={() => {}} pendingMove={null} setPendingMove={() => {}} srpAt={null}
        saving={false} saveError="" close={() => {}} finish={() => {}} tapRole={() => {}} invite={<div>INVITE-STEP</div>} />);
    expect(html.lastIndexOf('type="checkbox"')).toBeLessThan(html.indexOf('INVITE-STEP'));
  });
  test('offered only once a tick on has saved, for the role and this nucleus by name', () => {
    const t = src('./PeopleCard.tsx');
    const tap = t.slice(t.indexOf('async function tapRole'), t.indexOf('} catch', t.indexOf('async function tapRole')));
    expect(tap.indexOf('await writeRole(')).toBeLessThan(tap.indexOf('invite.offer('));
    expect(tap).toContain('if (on) invite.offer({ id: now.id, firstName: firstNameOf(now.name) }, role, { nucleus });');
    expect(t).toContain('invite={invite.step && cluster && invite.step.person.id === e.id ? <InviteStep key={invite.step.key} cluster={cluster} step={invite.step} /> : null}');
  });
});
