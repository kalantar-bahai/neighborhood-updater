import { describe, expect, test } from 'vitest';
import type { AccountInfo, Invitation, PersonSummary } from './clusterNotebook';
import { accessIcons, accessIndex, accessLine, accessOffer, accessPerson, accessView, withDeferral } from './accessRow';
import type { RoleHolding } from './clusterNotebook';

const person = (id: string): PersonSummary => ({ id, firstName: 'Ada', familyName: 'Example', middleNames: null, nickname: null, inSrp: true, place: null, placeSync: null } as PersonSummary);
const account = (id: string, a: Partial<AccountInfo> = {}): AccountInfo => ({
  individual: person(id), email: 'ada@example.com', createdAt: '2026-11-02T10:00:00Z', lastSeenAt: '2026-12-10T09:00:00Z', disabledAt: null, ...a,
});
const invitation = (id: string, who: string, i: Partial<Invitation> = {}): Invitation => ({
  id, individual: person(who), email: 'ada@example.org', role: null, entity: null, status: 'PENDING', invitedBy: null,
  createdAt: '2026-12-01T00:00:00Z', expiresAt: '2026-12-31T00:00:00Z', acceptedAt: null, replacedBy: null, ...i,
});

describe('accessIndex', () => {
  test("each person's account and the invitation that can still be acted on: pending first, else the latest expired", () => {
    const idx = accessIndex([account('p1')], [
      invitation('i1', 'p2', { status: 'EXPIRED', createdAt: '2026-11-01T00:00:00Z' }),
      invitation('i2', 'p2', { status: 'EXPIRED', createdAt: '2026-11-20T00:00:00Z' }),
      invitation('i3', 'p3', { status: 'EXPIRED' }),
      invitation('i4', 'p3', { status: 'PENDING' }),
      invitation('i5', 'p4', { status: 'ACCEPTED' }),
      invitation('i6', 'p5', { status: 'REVOKED' }),
    ]);
    expect(idx.get('p1')?.account?.email).toBe('ada@example.com');
    expect(idx.get('p2')?.invitation?.id).toBe('i2');
    expect(idx.get('p3')?.invitation?.id).toBe('i4');
    expect(idx.get('p4')?.invitation ?? null).toBeNull();
    expect(idx.get('p5')?.invitation ?? null).toBeNull();
    expect(idx.get('nobody')).toBeUndefined();
  });
});

describe('accessIcons: always four, enabled by the same rules as the old cards', () => {
  const none = { account: null, invitation: null };
  test('no account and no invitation: invite only', () => {
    expect(accessIcons(none, false)).toEqual({ invite: true, resend: false, cancel: false, revoke: false });
  });
  test('a pending invitation: resend and cancel, not invite', () => {
    expect(accessIcons({ account: null, invitation: invitation('i', 'p') }, false)).toEqual({ invite: false, resend: true, cancel: true, revoke: false });
  });
  test('an expired invitation: invite again, or resend or cancel it', () => {
    expect(accessIcons({ account: null, invitation: invitation('i', 'p', { status: 'EXPIRED' }) }, false)).toEqual({ invite: true, resend: true, cancel: true, revoke: false });
  });
  test('an enabled account: remove access, except on your own', () => {
    expect(accessIcons({ account: account('p'), invitation: null }, false)).toEqual({ invite: false, resend: false, cancel: false, revoke: true });
    expect(accessIcons({ account: account('p'), invitation: null }, true).revoke).toBe(false);
  });
  test('access removed: invite again', () => {
    expect(accessIcons({ account: account('p', { disabledAt: '2026-12-01T00:00:00Z' }), invitation: null }, false)).toEqual({ invite: true, resend: false, cancel: false, revoke: false });
  });
});

describe('accessLine: the short account line and the login email', () => {
  test('an account: since and last seen (or never seen), with its email', () => {
    expect(accessLine({ account: account('p'), invitation: null })).toEqual({ text: 'since 2026-11-02 · last seen 2026-12-10', email: 'ada@example.com', by: null });
    expect(accessLine({ account: account('p', { lastSeenAt: null }), invitation: null }).text).toBe('since 2026-11-02 · never seen');
  });
  test('invited, expired, removed, none', () => {
    expect(accessLine({ account: null, invitation: invitation('i', 'p') })).toEqual({ text: 'invited · expires 2026-12-31', email: 'ada@example.org', by: null });
    expect(accessLine({ account: null, invitation: invitation('i', 'p', { status: 'EXPIRED' }) }).text).toBe('invitation expired 2026-12-31');
    expect(accessLine({ account: account('p', { disabledAt: '2026-12-05T00:00:00Z' }), invitation: null })).toEqual({ text: 'access removed 2026-12-05', email: null, by: null });
    expect(accessLine({ account: account('p', { disabledAt: '2026-12-05T00:00:00Z' }), invitation: invitation('i', 'p') }).text).toBe('access removed 2026-12-05 · invited · expires 2026-12-31');
    expect(accessLine(undefined)).toEqual({ text: 'no account', email: null, by: null });
  });
});

test('accessPerson: the person for the invite form', () => {
  const p = accessPerson({ individual: person('p'), placePath: ['Locality A'], roles: [], listedFor: [], access: null }, { account: account('p', { disabledAt: '2026-12-05T00:00:00Z' }), invitation: null });
  expect(p).toMatchObject({ individual: { id: 'p' }, placePath: ['Locality A'], hasAccess: false, pendingInvitation: null, accessRemovedAt: '2026-12-05T00:00:00Z' });
});

describe('accessView: nothing until both accounts and invitations have loaded', () => {
  const off = { invite: false, resend: false, cancel: false, revoke: false };
  test('not loaded (or failed to load): every icon off and no account line, never a false "no account"', () => {
    expect(accessView(false, undefined, false)).toEqual({ icons: off, line: null });
    expect(accessView(false, { account: account('p'), invitation: null }, false)).toEqual({ icons: off, line: null });
  });
  test('loaded: the icons and the line', () => {
    expect(accessView(true, undefined, false)).toEqual({ icons: { ...off, invite: true }, line: { text: 'no account', email: null, by: null } });
  });
});

// Owner 2026-12-14 (#439): "invited · expires <date> · <email> · invited by <name>"; the same order when expired.
describe('accessLine: who invited them', () => {
  const ben = { ...person('b'), firstName: 'Ben' };
  test('after the email, "invited by" with the name; left out when nobody is recorded', () => {
    expect(accessLine({ account: null, invitation: invitation('i', 'p', { invitedBy: ben }) })).toEqual({ text: 'invited · expires 2026-12-31', email: 'ada@example.org', by: 'invited by Ben Example' });
    expect(accessLine({ account: null, invitation: invitation('i', 'p', { status: 'EXPIRED', invitedBy: ben }) }).by).toBe('invited by Ben Example');
  });
  test('an enabled account keeps its line', () => {
    expect(accessLine({ account: account('p'), invitation: invitation('i', 'p', { invitedBy: ben }) }).by).toBeNull();
  });
});

describe('accessOffer: the role an invitation offers, not held yet', () => {
  const at = (role: string, id: string, name: string): RoleHolding => ({ id: `r-${id}`, role, entity: { id, name, type: 'nucleus' }, start: null } as RoleHolding);
  const offering = (i: Partial<Invitation> = {}) => ({ account: null, invitation: invitation('i', 'p', { role: 'accompanier', entity: { id: 'N1', name: 'Nucleus B', type: 'nucleus' }, ...i }) });
  test('the role in the app\'s words, and the place', () => {
    expect(accessOffer(offering(), [])).toBe('offered: Accompanying · Nucleus B');
    expect(accessOffer(offering({ status: 'EXPIRED' }), [])).toBe('offered: Accompanying · Nucleus B');
  });
  test('a role with no place (Administrator)', () => {
    expect(accessOffer(offering({ role: 'Administrator', entity: null }), [])).toBe('offered: Administrator');
  });
  test('nothing without a role, without an invitation, or when they already hold it there', () => {
    expect(accessOffer(offering({ role: null, entity: null }), [])).toBeNull();
    expect(accessOffer({ account: null, invitation: null }, [])).toBeNull();
    expect(accessOffer(undefined, [])).toBeNull();
    expect(accessOffer(offering(), [at('accompanier', 'N1', 'Nucleus B')])).toBeNull();
    expect(accessOffer(offering(), [at('accompanier', 'N2', 'Elm Row'), at('contact', 'N1', 'Nucleus B')])).toBe('offered: Accompanying · Nucleus B');
  });
});

// #673 (Q314): a deferred invitation shows on the account line under ▶.
test('withDeferral adds "invitation deferred <date>" for a deferred person only', () => {
  const line = { text: 'no account', email: null, by: null };
  const deferred = { invitationState: 'DEFERRED', deferral: { deferredAt: '2026-12-31T10:00:00Z', deferredBy: null } } as never;
  expect(withDeferral(line, deferred)).toEqual({ text: 'no account · invitation deferred Dec 31, 2026', email: null, by: null });
  expect(withDeferral(line, { invitationState: 'NONE', deferral: null } as never)).toBe(line);
  expect(withDeferral(line, null)).toBe(line);
});
