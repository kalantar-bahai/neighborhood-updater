'use client';

import { useState } from 'react';
import type { AccountInfo, AdminListPerson, Invitation } from '@/lib/clusterNotebook';
import { accessIndex, accessOffer, accessPerson, accessView, withDeferral } from '@/lib/accessRow';
import { PersonName } from '../PersonName';
import CollapsibleCard from '../CollapsibleCard';
import RolesList from './RolesList';
import { useOpenPerson } from './useOpenPerson';
import { ICON_BTN, ICON_SVG, IconButton, PersonIconRow } from './RowIcons';
import InviteForm from './InviteForm';
import { useClusterList } from './useClusterList';
import { useInvitationActions } from './useInvitationActions';
import { useRemoveAccess } from './useRemoveAccess';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

// Admin → Roles (owner, 2026-12-14; Q207 replaced the Invite, No account yet, Accounts and old Roles cards with it):
// invitations, accounts and roles in one list.
// Each row: a twisty, the name, and four icons, always the same four, disabled where they don't apply; under them the
// roles line (#670); open, the account line above it. A tap on the name opens the person in place (as on a nucleus's
// People card), and a tap on their name there closes them. The rows, filters and paging are the Roles card's list;
// each row's account and invitation come from the cluster's accounts and invitations, matched by id.
export default function RolesCard({ cluster, me }: { cluster: string; me: { id: string } | null }) {
  // Closed at first, as every Admin card (owner 2026-12-14); nothing is read until it is first opened.
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(open);
  const { list: accounts, reload: reloadAccounts, loadError: accountsError } = useClusterList<AccountInfo>(
    `/api/admin/accounts?cluster=${encodeURIComponent(cluster)}`, 'accounts', "Couldn't load accounts", opened);
  const { list: invitations, reload: reloadInvitations, loadError: invitationsError } = useClusterList<Invitation>(
    `/api/admin/invitations?cluster=${encodeURIComponent(cluster)}`, 'invitations', "Couldn't load invitations", opened);
  // Until both have loaded, and while either failed, no row claims anything about accounts (accessView).
  const ready = !!accounts && !!invitations && !accountsError && !invitationsError;
  const index = accessIndex(accounts ?? [], invitations ?? []);
  // Something changed a person's roles (a role given with an invitation, roles ended with access): read the list again.
  const [listVersion, setListVersion] = useState(0);
  const relist = () => setListVersion(v => v + 1);

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [showEmail, setShowEmail] = useState<Set<string>>(new Set());
  const [inviteFor, setInviteFor] = useState<{ id: string; seq: number } | null>(null);
  // The person open in place (shared with People not in SRP).
  const opened_ = useOpenPerson(cluster, relist);
  const { person, leave } = opened_;
  const openPerson = opened_.open;

  // A cancel, or an expired invitation resent, can move them between account filters: read the list again.
  const invitationActions = useInvitationActions(cluster, reloadInvitations, relist);
  const removeAccess = useRemoveAccess(cluster, async () => { await reloadAccounts(); relist(); });

  // Closing a row also closes its invite form.
  const toggle = (id: string) => {
    const closing = expanded.has(id);
    setExpanded(s => { const n = new Set(s); if (closing) n.delete(id); else n.add(id); return n; });
    if (closing) setInviteFor(f => (f?.id === id ? null : f));
  };
  const expand = (id: string) => setExpanded(s => (s.has(id) ? s : new Set(s).add(id)));
  const flip = (id: string) => setShowEmail(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const row = (p: AdminListPerson, ctx: { roles: React.ReactNode }) => {
    const id = p.individual.id;
    const name = individualDisplayName(p.individual);
    const s = index.get(id);
    const inv = s?.invitation ?? null;
    const isOpen = expanded.has(id);
    const view = accessView(ready, s, id === me?.id);
    const offer = ready ? accessOffer(s, p.roles) : null;
    const invBusy = inv ? invitationActions.busy[inv.id] : undefined;
    return (
      <div>
        <PersonIconRow onOpen={() => openPerson(p.individual, false)} name={<PersonName name={name} inSrp={p.individual.inSrp} />}
          lead={<button type="button" onClick={() => toggle(id)} aria-expanded={isOpen} aria-label={`${name}: account`}
            style={{ ...ICON_BTN, width: 28, fontSize: 11, color: '#718096' }}>{isOpen ? '▼' : '▶'}</button>}
          icons={<AccessIcons name={name} enabled={{
            invite: view.icons.invite && inviteFor?.id !== id,
            resend: view.icons.resend && !invBusy, cancel: view.icons.cancel && !invBusy,
            revoke: view.icons.revoke && !removeAccess.busy[id] && removeAccess.confirm?.id !== id,
          }} on={{
            invite: () => { expand(id); setInviteFor(f => ({ id, seq: (f?.seq ?? 0) + 1 })); },
            resend: () => { if (inv) void invitationActions.act(inv, 'resend', id); },
            cancel: () => { if (inv) void invitationActions.act(inv, 'cancel', id); },
            revoke: () => removeAccess.ask(id),
          }} />} />
        {/* #670: the roles line always shows, so a closed row says why the person is listed; ▶ adds the account line. */}
        <div style={{ paddingLeft: 32, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          {isOpen && view.line && <AccountLine line={withDeferral(view.line, p.access)} full={showEmail.has(id)} onFlip={() => flip(id)} />}
          {ctx.roles || (!offer && <div style={{ fontSize: 12, color: '#a0aec0' }}>No roles</div>)}
          {offer && <OfferLine text={offer} />}
        </div>
        {isOpen && inviteFor?.id === id && (
          <div style={{ padding: '8px 0 4px 32px' }}>
            <InviteForm key={inviteFor.seq} cluster={cluster} person={accessPerson(p, s)}
              onSent={() => { setInviteFor(f => (f?.id === id ? null : f)); void reloadInvitations(); relist(); }} />
          </div>
        )}
        {removeAccess.confirmView(id, name)}
        {removeAccess.notes(id)}
        {invitationActions.errors[id] && <div style={{ color: '#c53030', fontSize: 13, marginTop: 6 }}>{invitationActions.errors[id]}</div>}
      </div>
    );
  };

  const panel = opened_.panel();

  return (
    <CollapsibleCard title="Roles" open={open} onToggle={() => { setOpen(o => !o); setOpened(true); }} keepBody>
      {(accountsError || invitationsError) && <div role="alert" style={{ color: '#c53030', fontSize: 13, marginBottom: 6 }}>{accountsError || invitationsError}</div>}
      <RolesList cluster={cluster} active={opened} version={listVersion}
        open={person && { id: person.individual.id, top: person.top, panel, ready: opened_.ready }} leave={leave}
        // Add person: open them above the list, whether or not their row is loaded.
        onAdded={p => openPerson(p.individual, true)}
        row={(p, ctx) => row(p, ctx)} />
    </CollapsibleCard>
  );
}

// The account line: the state, the login email, then who invited them. Closed it is one line that never widens the
// card: the email gives way first, then "invited by", then the state. A tap shows it all, wrapped (a phone has no hover).
const CUT: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 };
export function AccountLine({ line, full, onFlip }: { line: { text: string; email: string | null; by: string | null }; full: boolean; onFlip: () => void }) {
  // How readily each part gives way, closed: the email first (down to "· c…", so it's seen to be there), then "invited
  // by"; the state never (the card clips it rather than widen).
  const parts: [string, number][] = [[line.text, 0], ...(line.email ? [[`· ${line.email}`, 1000] as [string, number]] : []), ...(line.by ? [[`· ${line.by}`, 1] as [string, number]] : [])];
  // Open, it reads as one sentence that wraps (break anywhere in a long email).
  const style: React.CSSProperties = full
    ? { display: 'block', fontSize: 12, color: '#4a5568', minWidth: 0, overflowWrap: 'anywhere' }
    : { display: 'flex', gap: 4, flexWrap: 'nowrap', overflow: 'hidden', fontSize: 12, color: '#4a5568', minWidth: 0 };
  const spans = parts.map(([t, shrink], i) => full
    ? <span key={t}>{i > 0 && ' '}{t}</span>
    : <span key={t} style={{ ...CUT, flexShrink: shrink, ...(shrink === 1000 ? { minWidth: 28 } : {}) }}>{t}</span>);
  if (parts.length === 1) return <div style={style}>{spans}</div>;
  return (
    <button type="button" onClick={onFlip} aria-expanded={full} title={parts.map(p => p[0]).join(' ')}
      style={{ ...style, background: 'none', border: 'none', padding: 0, fontFamily: 'inherit', lineHeight: 1.4, cursor: 'pointer', textAlign: 'left', width: '100%' }}>
      {spans}
    </button>
  );
}

// The role an invitation offers, not held yet: grey and in italics, so it never reads as a role they have.
export function OfferLine({ text }: { text: string }) {
  return <div style={{ ...CUT, fontSize: 12, color: '#718096', fontStyle: 'italic' }}>{text}</div>;
}

const svg = ICON_SVG;
const ICONS = {
  invite: <svg {...svg}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>,
  resend: <svg {...svg}><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8" /><path d="M21 3v5h-5" /></svg>,
  cancel: <svg {...svg}><circle cx="12" cy="12" r="9" /><path d="m15 9-6 6M9 9l6 6" /></svg>,
  revoke: <svg {...svg}><circle cx="9" cy="8" r="4" /><path d="M3 21v-1a6 6 0 0 1 12 0v1" /><path d="M16 11h6" /></svg>,
};
type Which = keyof typeof ICONS;
const ORDER: Which[] = ['invite', 'resend', 'cancel', 'revoke'];
const TIPS: Record<Which, string> = { invite: 'Invite', resend: 'Resend invitation', cancel: 'Cancel invitation', revoke: 'Remove access' };
const LABELS: Record<Which, (name: string) => string> = {
  invite: n => `Invite ${n}`, resend: n => `Resend ${n}'s invitation`, cancel: n => `Cancel ${n}'s invitation`, revoke: n => `Remove ${n}'s access`,
};

// The four icons, always all four in this order; those that don't apply are disabled.
export function AccessIcons({ name, enabled, on }: { name: string; enabled: Record<Which, boolean>; on: Record<Which, () => void> }) {
  return (
    <span style={{ display: 'inline-flex', flexShrink: 0 }}>
      {ORDER.map(w => (
        <IconButton key={w} icon={ICONS[w]} label={LABELS[w](name)} tip={TIPS[w]} enabled={enabled[w]} danger={w === 'revoke' || w === 'cancel'} onClick={on[w]} />
      ))}
    </span>
  );
}
