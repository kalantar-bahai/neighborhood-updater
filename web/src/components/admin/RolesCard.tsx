'use client';

import { useRef, useState } from 'react';
import type { AccountInfo, AdminListPerson, Invitation, PersonSummary } from '@/lib/clusterNotebook';
import { accessIndex, accessOffer, accessPerson, accessView } from '@/lib/accessRow';
import { individualDisplayName } from '@/lib/personName';
import { PersonName } from '../PersonName';
import CollapsibleCard from '../CollapsibleCard';
import RolesList from './RolesList';
import AdminPersonPanel, { type PanelTrack } from './AdminPersonPanel';
import InviteForm from './InviteForm';
import { useClusterList } from './useClusterList';
import { useInvitationActions } from './useInvitationActions';
import { useRemoveAccess } from './useRemoveAccess';

// Admin → Roles (owner, 2026-12-14; Q207 replaced the Invite, No account yet, Accounts and old Roles cards with it):
// invitations, accounts and roles in one list.
// Each row: a twisty, the name, and four icons, always the same four, disabled where they don't apply. Open, the
// row shows the account line and the roles line; a tap on the name opens the person in place (as on a nucleus's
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
  // The person open: in place of their row, or above the list (top) when just added. seq keys their panel.
  const [person, setPerson] = useState<{ individual: PersonSummary; top: boolean; isNew: boolean; seq: number } | null>(null);
  // What the open panel reports: changed while open (read the list again on close), a note typed and not saved.
  const track = useRef<PanelTrack>({ changed: false, dirty: false });

  // A cancel, or an expired invitation resent, can move them between account filters: read the list again.
  const invitationActions = useInvitationActions(cluster, reloadInvitations, relist);
  const removeAccess = useRemoveAccess(cluster, async () => { await reloadAccounts(); relist(); });

  // Closing the open person any way at all (their name, another person, a filter or the search): a note typed and not
  // saved asks first; a change made while they were open reads the list again. false: they stay open.
  const leave = (): boolean => {
    if (!person) return true;
    if (track.current.dirty && !window.confirm('Discard your changes?')) return false;
    const changed = track.current.changed;
    track.current = { changed: false, dirty: false };
    setPerson(null);
    if (changed) relist();
    return true;
  };
  const openPerson = (individual: PersonSummary, isNew: boolean) => {
    if (person?.individual.id === individual.id && !isNew) return;
    if (!leave()) return;
    track.current = { changed: isNew, dirty: false };
    setPerson(x => ({ individual, top: isNew, isNew, seq: (x?.seq ?? 0) + 1 }));
    if (isNew) relist();
  };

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
        <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
          <button type="button" onClick={() => toggle(id)} aria-expanded={isOpen} aria-label={`${name}: account and roles`}
            style={{ ...ICON_BTN, width: 28, fontSize: 11, color: '#718096' }}>{isOpen ? '▼' : '▶'}</button>
          <button type="button" onClick={() => openPerson(p.individual, false)}
            style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 'none', padding: '0 4px', minHeight: 40, cursor: 'pointer', fontSize: 14, color: 'inherit', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            <PersonName name={name} inSrp={p.individual.inSrp} />
          </button>
          <AccessIcons name={name} enabled={{
            invite: view.icons.invite && inviteFor?.id !== id,
            resend: view.icons.resend && !invBusy, cancel: view.icons.cancel && !invBusy,
            revoke: view.icons.revoke && !removeAccess.busy[id] && removeAccess.confirm?.id !== id,
          }} on={{
            invite: () => { expand(id); setInviteFor(f => ({ id, seq: (f?.seq ?? 0) + 1 })); },
            resend: () => { if (inv) void invitationActions.act(inv, 'resend', id); },
            cancel: () => { if (inv) void invitationActions.act(inv, 'cancel', id); },
            revoke: () => removeAccess.ask(id),
          }} />
        </div>
        {isOpen && (
          <div style={{ paddingLeft: 32, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            {view.line && <AccountLine line={view.line} full={showEmail.has(id)} onFlip={() => flip(id)} />}
            {ctx.roles || (!offer && <div style={{ fontSize: 12, color: '#a0aec0' }}>No roles</div>)}
            {offer && <OfferLine text={offer} />}
          </div>
        )}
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

  // Which open person's details are in (by seq), so the list stops aligning them.
  const [loadedSeq, setLoadedSeq] = useState<number | null>(null);
  const panel = person && (
    <AdminPersonPanel key={`${person.individual.id}:${person.seq}`} cluster={cluster} person={person} isNew={person.isNew}
      onTrack={t => { track.current = t; }} onLoaded={() => setLoadedSeq(person.seq)}
      onClose={changed => { track.current = { changed: false, dirty: false }; setPerson(null); if (changed) relist(); }} />
  );

  return (
    <CollapsibleCard title="Roles" open={open} onToggle={() => { setOpen(o => !o); setOpened(true); }} keepBody>
      {(accountsError || invitationsError) && <div role="alert" style={{ color: '#c53030', fontSize: 13, marginBottom: 6 }}>{accountsError || invitationsError}</div>}
      <RolesList cluster={cluster} active={opened} version={listVersion}
        open={person && { id: person.individual.id, top: person.top, panel, ready: loadedSeq === person.seq }} leave={leave}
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

const ICON_BTN: React.CSSProperties = {
  width: 40, height: 40, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  background: 'none', border: 'none', borderRadius: 6, padding: 0, cursor: 'pointer', color: '#2b6cb0',
};
const svg = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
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
        <button key={w} type="button" disabled={!enabled[w]} onClick={on[w]} aria-label={LABELS[w](name)} title={TIPS[w]}
          style={{ ...ICON_BTN, color: w === 'revoke' || w === 'cancel' ? '#c53030' : ICON_BTN.color, opacity: enabled[w] ? 1 : 0.25, cursor: enabled[w] ? 'pointer' : 'default' }}>
          {ICONS[w]}
        </button>
      ))}
    </span>
  );
}
