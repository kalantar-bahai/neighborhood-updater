import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccessIcons, AccountLine, OfferLine } from './TestRolesCard';
import RolesList from './RolesList';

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

  // Review of #435, 1: until both accounts and invitations have loaded (and while either failed), no false "no account".
  test('rows wait for both lists, and stay blank beside a load error', () => {
    const t = src('./TestRolesCard.tsx');
    expect(t).toContain('const ready = !!accounts && !!invitations && !accountsError && !invitationsError;');
    expect(t).toContain('accessView(ready, s,');
  });

  // 2: another person, a filter or the search closes the open one the same way as their name: ask, then re-read.
  test('every way of closing the open person asks first and keeps what changed', () => {
    const t = src('./TestRolesCard.tsx');
    const leave = t.slice(t.indexOf('const leave = ()'), t.indexOf('const openPerson'));
    expect(leave).toContain("window.confirm('Discard your changes?')");
    expect(leave).toContain('if (changed) relist();');
    expect(t.slice(t.indexOf('const openPerson'), t.indexOf('// Closing a row'))).toContain('if (!leave()) return;');
    expect(t).toContain('onTrack={t => { track.current = t; }}');
    const list = src('./RolesList.tsx');
    expect(list).toContain('const guarded = <T,>(set: (v: T) => void) => (v: T) => { if (!leave || leave()) set(v); };');
    for (const s of ['setRole = guarded(', 'setPlace = guarded(', 'setSearch = guarded(']) expect(list).toContain(s);
  });

  // 3: a re-read keeps the list where it is now, not where it was at the last pick.
  test('a re-read starts from the current scroll position', () => {
    expect(src('./RolesList.tsx')).toContain('if (again && scroll.current && scroll.current.clientHeight > 0) scrollTop.current = scroll.current.scrollTop;');
  });

  // 4: someone whose row isn't loaded (just added, a later page) opens above the list.
  test('the open person shows even without their row', () => {
    const h = renderToStaticMarkup(<RolesList cluster="Example" hidden={false} active={false} version={0} onPick={noop}
      open={{ id: 'p-9', top: false, panel: <div>OPEN PANEL</div> }} />);
    expect(h).toContain('OPEN PANEL');
    expect(h.indexOf('OPEN PANEL')).toBeLessThan(h.indexOf('overflow-y:auto'));
  });

  // #436: the account filter, email search and the involved default (cluster-notebook #475); Roles keeps today's list.
  test('Test Roles asks for the account filter and email search; Roles does not', () => {
    expect(src('./TestRolesCard.tsx')).toContain('<RolesList access ');
    expect(src('./RolesCard.tsx')).not.toMatch(/<RolesList[^>]*\baccess\b/);
    const h = renderToStaticMarkup(<RolesList access cluster="Example" hidden={false} active={false} version={0} onPick={noop} />);
    expect(h).toContain('aria-label="Filter by account"');
    expect(h).toContain('placeholder="Search names or email…"');
    const roles = renderToStaticMarkup(<RolesList cluster="Example" hidden={false} active={false} version={0} onPick={noop} />);
    expect(roles).not.toContain('Filter by account');
    expect(roles).toContain('placeholder="Search names…"');
  });

  test('Clear filters clears the account filter too; only chosen filters count as filters', () => {
    const list = src('./RolesList.tsx');
    expect(list).toContain("setRoleNow('all'); setPlaceNow('all'); setAccountNow('all');");
    expect(list).toContain("const filtered = role !== 'all' || place !== 'all' || (access && account !== 'all');");
  });

  test('every action that can change who matches reads the list again', () => {
    const t = src('./TestRolesCard.tsx');
    expect(t).toContain('useInvitationActions(cluster, reloadInvitations, relist)');
    expect(t).toContain('useRemoveAccess(cluster, async () => { await reloadAccounts(); relist(); })');
    expect(t).toContain('void reloadInvitations(); relist();');
  });

  // #439 (owner 2026-12-14): "invited · expires <date> · <email> · invited by <name>", one line until tapped.
  test('the invitation line: state, email, inviter in that order; one line, the email giving way first; a tap shows it all', () => {
    const line = { text: 'invited · expires 2026-12-31', email: 'cara@example.org', by: 'invited by Ada Example' };
    const closed = renderToStaticMarkup(<AccountLine line={line} full={false} onFlip={noop} />);
    const at = ['invited · expires 2026-12-31', '· cara@example.org', '· invited by Ada Example'].map(t => closed.indexOf(t));
    expect(at.every(i => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(closed).toContain('flex-wrap:nowrap');
    expect(closed).toMatch(/flex-shrink:1000">· cara@example.org/);
    expect(closed).toMatch(/flex-shrink:1">· invited by Ada Example/);
    expect(closed).toContain('aria-expanded="false"');
    const open = renderToStaticMarkup(<AccountLine line={line} full onFlip={noop} />);
    expect(open).toContain('display:block');
    expect(open).not.toContain('text-overflow:ellipsis');
    expect(open).toContain('cara@example.org');
  });

  test('the role offered reads as not held: grey italics, after any roles', () => {
    const h = renderToStaticMarkup(<OfferLine text="offered: Accompanying · Parkside" />);
    expect(h).toContain('font-style:italic');
    expect(h).toContain('offered: Accompanying · Parkside');
    const t = src('./TestRolesCard.tsx');
    expect(t.indexOf('{ctx.roles ||')).toBeLessThan(t.indexOf('{offer && <OfferLine'));
    expect(t).toContain("{ctx.roles || (!offer && <div style={{ fontSize: 12, color: '#a0aec0' }}>No roles</div>)}");
  });
});
