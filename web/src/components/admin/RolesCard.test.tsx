import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccessIcons, AccountLine, OfferLine } from './RolesCard';
import RolesList from './RolesList';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const noop = () => {};

// Admin → Roles (owner, 2026-12-14; Q207): invitations, accounts and roles in one list.
describe('Roles', () => {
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

  test('first in each cluster, and the old Invite, No account yet and Accounts cards are gone (Q207)', () => {
    const a = src('./ClusterCards.tsx');
    expect(a.indexOf('<RolesCard')).toBeLessThan(a.indexOf('<ItemsCard'));
    expect(a).not.toMatch(/InviteCard|NoAccountCard|AccountsCard|TestRolesCard/);
  });

  test('a person opens in place and closes from their name, as on a nucleus', () => {
    const panel = src('./AdminPersonPanel.tsx');
    expect(panel).toContain('onHeaderClick={close}');
    expect(panel).toContain("window.confirm('Discard your changes?')");
    expect(panel).not.toContain('>Change<');
  });

  // Review of #435, 1: until both accounts and invitations have loaded (and while either failed), no false "no account".
  test('rows wait for both lists, and stay blank beside a load error', () => {
    const t = src('./RolesCard.tsx');
    expect(t).toContain('const ready = !!accounts && !!invitations && !accountsError && !invitationsError;');
    expect(t).toContain('accessView(ready, s,');
  });

  // 2: another person, a filter or the search closes the open one the same way as their name: ask, then re-read.
  test('every way of closing the open person asks first and keeps what changed', () => {
    // The shared open-in-place logic (useOpenPerson), used by Roles and People not in SRP.
    const t = src('./useOpenPerson.tsx');
    const leave = t.slice(t.indexOf('const leave = ()'), t.indexOf('const open = '));
    expect(leave).toContain("window.confirm('Discard your changes?')");
    expect(leave).toContain('if (changed) onChanged();');
    expect(t.slice(t.indexOf('const open = '), t.indexOf('const panel = '))).toContain('if (!leave()) return;');
    expect(t).toContain('onTrack={t => { track.current = t; }}');
    expect(src('./RolesCard.tsx')).toContain('const opened_ = useOpenPerson(cluster, relist);');
    const list = src('./RolesList.tsx');
    expect(list).toContain('const guarded = <T,>(set: (v: T) => void) => (v: T) => { if (leave()) set(v); };');
    for (const s of ['setRole = guarded(', 'setPlace = guarded(', 'setSearch = guarded(']) expect(list).toContain(s);
  });

  // 3: a re-read keeps the list where it is now, not where it was at the last pick.
  test('a re-read starts from the current scroll position', () => {
    expect(src('./RolesList.tsx')).toContain('if (again && scroll.current && scroll.current.clientHeight > 0) scrollTop.current = scroll.current.scrollTop;');
  });

  // 4: someone whose row isn't loaded (just added, a later page) opens above the list.
  test('the open person shows even without their row', () => {
    const h = renderToStaticMarkup(<RolesList cluster="Example" active={false} version={0} onAdded={noop} row={() => null} leave={() => true}
      open={{ id: 'p-9', top: false, panel: <div>OPEN PANEL</div> }} />);
    expect(h).toContain('OPEN PANEL');
    expect(h.indexOf('OPEN PANEL')).toBeLessThan(h.indexOf('overflow-y:auto'));
  });

  // #436: the account filter, email search and the involved default (cluster-notebook #475).
  test('the account filter and email search', () => {
    const h = renderToStaticMarkup(<RolesList cluster="Example" active={false} version={0} onAdded={noop} row={() => null} leave={() => true} open={null} />);
    expect(h).toContain('aria-label="Filter by account"');
    expect(h).toContain('placeholder="Search names or email…"');
  });

  test('Clear filters clears the account and invitation (#673) filters too; only chosen filters count as filters', () => {
    const list = src('./RolesList.tsx');
    expect(list).toContain("setRoleNow('all'); setPlaceNow('all'); setAccountNow('all'); setInvitationNow('all');");
    expect(list).toContain("const filtered = role !== 'all' || place !== 'all' || account !== 'all' || invitation !== 'all';");
  });

  test('every action that can change who matches reads the list again', () => {
    const t = src('./RolesCard.tsx');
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
    const h = renderToStaticMarkup(<OfferLine text="offered: Accompanying · Nucleus B" />);
    expect(h).toContain('font-style:italic');
    expect(h).toContain('offered: Accompanying · Nucleus B');
    const t = src('./RolesCard.tsx');
    expect(t.indexOf('{ctx.roles ||')).toBeLessThan(t.indexOf('{offer && <OfferLine'));
    expect(t).toContain("{ctx.roles || (!offer && <div style={{ fontSize: 12, color: '#a0aec0' }}>No roles</div>)}");
  });

  // #670: each row's roles line shows without opening it; ▶ opens only the account line (and the invite form).
  test('the roles line shows on a closed row; ▶ opens the account line', () => {
    const t = src('./RolesCard.tsx');
    expect(t).not.toMatch(/\{isOpen && \(\s*<div style=\{\{ paddingLeft: 32/);
    expect(t).toContain('{isOpen && view.line && <AccountLine');
    expect(t).toContain('aria-label={`${name}: account`}');
  });
});
