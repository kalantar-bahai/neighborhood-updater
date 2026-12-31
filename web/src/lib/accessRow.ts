import type { PersonAccess } from './clusterNotebook';
import { deferredLine } from './inviteStep';
import type { AccountInfo, AdminListPerson, AdminPerson, Invitation, RoleHolding } from './clusterNotebook';
import { canResendOrCancel } from './admin';
import { anyRoleLabel } from './adminRolesList';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

// Admin → Roles (owner, 2026-12-14): each person's account and invitation, read from the cluster's accounts and
// invitations and matched to the list's rows by id.
export type AccessState = { account: AccountInfo | null; invitation: Invitation | null };

const day = (iso: string) => iso.slice(0, 10);

// The invitation a row acts on: a pending one (soonest to expire), else the latest expired one. Accepted and cancelled
// ones are left out (an accepted one became the account).
export function accessIndex(accounts: AccountInfo[], invitations: Invitation[]): Map<string, AccessState> {
  const idx = new Map<string, AccessState>();
  const at = (id: string) => { let s = idx.get(id); if (!s) { s = { account: null, invitation: null }; idx.set(id, s); } return s; };
  for (const a of accounts) at(a.individual.id).account = a;
  const better = (i: Invitation, have: Invitation | null) => !have
    || (i.status === 'PENDING' && (have.status !== 'PENDING' || i.expiresAt < have.expiresAt))
    || (i.status !== 'PENDING' && have.status !== 'PENDING' && i.createdAt > have.createdAt);
  for (const i of invitations) {
    if (!canResendOrCancel(i.status)) continue;
    const s = at(i.individual.id);
    if (better(i, s.invitation)) s.invitation = i;
  }
  return idx;
}

// The four icons, by the old cards' rules: invite without an enabled account or a pending invitation; resend and
// cancel per canResendOrCancel; remove access on an enabled account that isn't the caller's own.
export function accessIcons(s: AccessState | undefined, isSelf: boolean): { invite: boolean; resend: boolean; cancel: boolean; revoke: boolean } {
  const enabled = !!s?.account && !s.account.disabledAt;
  const inv = s?.invitation ?? null;
  return {
    invite: !enabled && inv?.status !== 'PENDING',
    resend: !!inv,
    cancel: !!inv,
    revoke: enabled && !isSelf,
  };
}

// The first line under an open row: the state, the login email (an enabled account's, else the invitation's), and for an
// invitation who sent it (owner 2026-12-14: "invited · expires <date> · <email> · invited by <name>"; the same order when
// expired; no "invited by" when nobody is recorded).
export function accessLine(s: AccessState | undefined): { text: string; email: string | null; by: string | null } {
  const a = s?.account ?? null;
  const i = s?.invitation ?? null;
  if (a && !a.disabledAt) {
    const text = [a.createdAt ? `since ${day(a.createdAt)}` : '', a.lastSeenAt ? `last seen ${day(a.lastSeenAt)}` : 'never seen'].filter(Boolean).join(' · ');
    return { text, email: a.email, by: null };
  }
  const parts: string[] = [];
  if (a?.disabledAt) parts.push(`access removed ${day(a.disabledAt)}`);
  if (i) parts.push(i.status === 'PENDING' ? `invited · expires ${day(i.expiresAt)}` : `invitation expired ${day(i.expiresAt)}`);
  if (!parts.length) return { text: 'no account', email: null, by: null };
  return { text: parts.join(' · '), email: i?.email ?? null, by: i?.invitedBy ? `invited by ${individualDisplayName(i.invitedBy)}` : null };
}

// A deferred invitation (#673, Q314; cluster-notebook #810's row access): "· invitation deferred <date>" on the line.
export function withDeferral<L extends { text: string }>(line: L, access: PersonAccess | null | undefined): L {
  if (access?.invitationState !== 'DEFERRED' || !access.deferral) return line;
  return { ...line, text: `${line.text} · ${deferredLine(access.deferral.deferredAt)}` };
}

// The role a pending or expired invitation offers, not held yet ("offered: Accompanying · Nucleus B", in the app's role
// words). None without an invitation or a role, or when they already hold that role at that place.
export function accessOffer(s: AccessState | undefined, roles: RoleHolding[]): string | null {
  const i = s?.invitation ?? null;
  if (!i?.role) return null;
  if (roles.some(h => h.role === i.role && (h.entity?.id ?? null) === (i.entity?.id ?? null))) return null;
  return `offered: ${[anyRoleLabel(i.role), i.entity?.name].filter(Boolean).join(' · ')}`;
}

// A row's person for the invite form.
export function accessPerson(p: AdminListPerson, s: AccessState | undefined): AdminPerson {
  const a = s?.account ?? null;
  const i = s?.invitation ?? null;
  return {
    individual: p.individual, ageCategory: null, placePath: p.placePath, hasAccess: !!a && !a.disabledAt,
    pendingInvitation: i?.status === 'PENDING' ? { id: i.id, expiresAt: i.expiresAt } : null,
    accessRemovedAt: a?.disabledAt ?? null,
  };
}

// A row's icons and account line. Until both the accounts and the invitations have loaded (or while either failed),
// nothing is known: every icon is off and there is no line, rather than everyone looking like "no account".
export function accessView(ready: boolean, s: AccessState | undefined, isSelf: boolean) {
  if (!ready) return { icons: { invite: false, resend: false, cancel: false, revoke: false }, line: null };
  return { icons: accessIcons(s, isSelf), line: accessLine(s) };
}
