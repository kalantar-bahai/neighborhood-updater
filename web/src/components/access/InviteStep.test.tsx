import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import InviteForm from '../admin/InviteForm';
import { InviteBox, DeferredLine } from './InviteStep';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const person = { individual: { id: 'I1' } } as never;

// #673 (owner Q314): the invite step after a role is given, the same everywhere.
describe('InviteForm with a preset role', () => {
  test('no role picker and no roles line; Email, Expires in, Invite and what the caller adds beside it', () => {
    const h = renderToStaticMarkup(<InviteForm cluster="XX-100" person={person} preset={{ role: 'accompanier', entityId: 'N1' }}
      aside={<button type="button">Defer</button>} onSent={() => {}} />);
    expect(h).not.toContain('No new role');
    expect(h).toContain('Email');
    expect(h).toContain('Expires in (days)');
    expect(h.indexOf('>Invite</button>')).toBeLessThan(h.indexOf('>Defer</button>'));
  });
  test('without a preset, Admin → Roles keeps its role picker', () => {
    expect(renderToStaticMarkup(<InviteForm cluster="XX-100" person={person} onSent={() => {}} />)).toContain('No new role');
  });
  test("a preset form fills the email from the person's details, which any role-giver may read", () => {
    const t = src('../admin/InviteForm.tsx');
    expect(t).toContain('/api/person-details?individualId=');
  });
});

describe('InviteBox and DeferredLine', () => {
  test("the move question's blue box, headed with the role; Defer is 44px", () => {
    const h = renderToStaticMarkup(<InviteBox cluster="XX-100" person={{ id: 'I1', firstName: 'Jane' }} role="accompanier" at={{ nucleus: 'Maple Court' }}
      canDefer deferring={false} error="" onDefer={() => {}} onSent={() => {}} />);
    expect(h).toContain('background:#ebf8ff');
    expect(h).toContain('border:1px solid #bee3f8');
    expect(h).toContain('Accompanying: invite Jane to sign in?');
    expect(h).toMatch(/min-height:44px[^>]*>Defer<\/button>/);
  });
  test('no Defer when cluster-notebook says the caller may not', () => {
    const h = renderToStaticMarkup(<InviteBox cluster="XX-100" person={{ id: 'I1', firstName: 'Jane' }} role="accompanier" at={{ nucleus: 'Maple Court' }}
      canDefer={false} deferring={false} error="" onDefer={() => {}} onSent={() => {}} />);
    expect(h).not.toContain('>Defer</button>');
  });
  test('the deferred line: grey, the date, and Invite to open the step again', () => {
    const h = renderToStaticMarkup(<DeferredLine deferredAt="2026-12-31T10:00:00Z" onInvite={() => {}} />);
    expect(h).toContain('invitation deferred Dec 31, 2026 · ');
    expect(h).toContain('>Invite</button>');
    expect(h).toContain('color:#718096');
  });
  test('the step reads the person and the access roles, and shows nothing until both are in (no flash)', () => {
    const t = src('./InviteStep.tsx');
    expect(t).toContain('/api/access?individualId=');
    expect(t).toContain('/api/access/roles');
    expect(t).toContain('if (!loaded) return null;');
  });
});
