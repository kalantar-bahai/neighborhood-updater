import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccessIcons } from './TestRolesCard';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const noop = () => {};

// Admin → Test Roles (owner, 2026-12-14): Invite, No account yet, Accounts and Roles in one list.
describe('Test Roles', () => {
  test('four icons, always in the same order, each named; those that do not apply are disabled', () => {
    const h = renderToStaticMarkup(<AccessIcons name="Ada Example"
      enabled={{ invite: false, resend: true, cancel: true, revoke: false }} on={{ invite: noop, resend: noop, cancel: noop, revoke: noop }} />);
    const labels = ['Invite Ada Example', "Resend Ada Example&#x27;s invitation", "Cancel Ada Example&#x27;s invitation", "Remove Ada Example&#x27;s access"];
    const at = labels.map(l => h.indexOf(`aria-label="${l}"`));
    expect(at.every(i => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(h.match(/<button[^>]*disabled=""/g)?.length).toBe(2);
    for (const tip of ['Invite', 'Resend invitation', 'Cancel invitation', 'Remove access']) expect(h).toContain(`title="${tip}"`);
  });

  test('first in each cluster, before the four cards it may replace', () => {
    const a = src('./AdminClient.tsx');
    expect(a.indexOf('<TestRolesCard')).toBeGreaterThan(0);
    expect(a.indexOf('<TestRolesCard')).toBeLessThan(a.indexOf('<InviteCard'));
  });

  test('the same code as the old cards (owner: "SAME code")', () => {
    const t = src('./TestRolesCard.tsx');
    for (const [file, part] of [
      ['./InviteCard.tsx', '<InviteForm'], ['./InviteCard.tsx', 'useInvitationActions('],
      ['./AccountsCard.tsx', 'useRemoveAccess('], ['./RolesCard.tsx', '<AdminPersonPanel'], ['./RolesCard.tsx', '<RolesList'],
    ]) {
      expect(src(file), `${file} ${part}`).toContain(part);
      expect(t, part).toContain(part);
    }
  });

  test('a person opens in place and closes from their name, as on a nucleus; Roles keeps Change', () => {
    expect(src('./TestRolesCard.tsx')).toContain('closeBy="header"');
    expect(src('./RolesCard.tsx')).toContain('closeBy="change"');
    const panel = src('./AdminPersonPanel.tsx');
    expect(panel).toContain("onHeaderClick={closeBy === 'header' ? close : undefined}");
    expect(panel).toContain("window.confirm('Discard your changes?')");
  });
});
