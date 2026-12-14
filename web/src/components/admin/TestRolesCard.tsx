'use client';

import { useState } from 'react';
import type { AccountInfo, AdminListPerson, Invitation } from '@/lib/clusterNotebook';
import { accessIcons, accessIndex, accessLine, accessPerson } from '@/lib/accessRow';
import { individualDisplayName } from '@/lib/personName';
import { PersonName } from '../PersonName';
import CollapsibleCard from '../CollapsibleCard';
import RolesList from './RolesList';
import AdminPersonPanel from './AdminPersonPanel';
import InviteForm from './InviteForm';
import { useClusterList } from './useClusterList';
import { useInvitationActions } from './useInvitationActions';
import { useRemoveAccess } from './useRemoveAccess';

// Admin → Test Roles (owner, 2026-12-14): Invite, No account yet, Accounts and Roles in one list, on trial beside them.
// Each row: a twisty, the name, and four icons, always the same four, disabled where they don't apply. Open, the
// row shows the account line and the roles line; a tap on the name opens the person in place (as on a nucleus's
// People card), and a tap on their name there closes them. The rows, filters and paging are the Roles card's list;
// each row's account and invitation come from the cluster's accounts and invitations, matched by id.
export default function TestRolesCard({ cluster, me }: { cluster: string; me: { id: string } | null }) {
  const [open, setOpen] = useState(true);
  const [opened, setOpened] = useState(open);
  const { list: accounts, reload: reloadAccounts, loadError: accountsError } = useClusterList<AccountInfo>(
    `/api/admin/accounts?cluster=${encodeURIComponent(cluster)}`, 'accounts', "Couldn't load accounts");
  const { list: invitations, reload: reloadInvitations, loadError: invitationsError } = useClusterList<Invitation>(
    `/api/admin/invitations?cluster=${encodeURIComponent(cluster)}`, 'invitations', "Couldn't load invitations");
  const index = accessIndex(accounts ?? [], invitations ?? []);
  // Something changed a person's roles (a role given with an invitation, roles ended with access): read the list again.
  const [listVersion, setListVersion] = useState(0);
  const relist = () => setListVersion(v => v + 1);

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [inviteFor, setInviteFor] = useState<{ id: string; seq: number } | null>(null);
  const [person, setPerson] = useState<{ id: string; isNew: boolean; seq: number } | null>(null);

  const invitationActions = useInvitationActions(cluster, reloadInvitations);
  const removeAccess = useRemoveAccess(cluster, async () => { await reloadAccounts(); relist(); });

  // Closing a row also closes its invite form.
  const toggle = (id: string) => {
    const closing = expanded.has(id);
    setExpanded(s => { const n = new Set(s); if (closing) n.delete(id); else n.add(id); return n; });
    if (closing) setInviteFor(f => (f?.id === id ? null : f));
  };
  const expand = (id: string) => setExpanded(s => (s.has(id) ? s : new Set(s).add(id)));

  const row = (p: AdminListPerson, ctx: { roles: React.ReactNode }) => {
    const id = p.individual.id;
    const name = individualDisplayName(p.individual);
    if (person?.id === id) {
      return (
        <AdminPersonPanel key={`${id}:${person.seq}`} cluster={cluster} person={p} isNew={person.isNew} closeBy="header"
          onClose={changed => { setPerson(null); if (changed) relist(); }} />
      );
    }
    const s = index.get(id);
    const inv = s?.invitation ?? null;
    const isOpen = expanded.has(id);
    const line = accessLine(s);
    const invBusy = inv ? invitationActions.busy[inv.id] : undefined;
    const enabled = accessIcons(s, id === me?.id);
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
          <button type="button" onClick={() => toggle(id)} aria-expanded={isOpen} aria-label={`${name}: account and roles`}
            style={{ ...ICON_BTN, width: 28, fontSize: 11, color: '#718096' }}>{isOpen ? '▼' : '▶'}</button>
          <button type="button" onClick={() => setPerson(x => ({ id, isNew: false, seq: (x?.seq ?? 0) + 1 }))}
            style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 'none', padding: '0 4px', minHeight: 40, cursor: 'pointer', fontSize: 14, color: 'inherit', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            <PersonName name={name} inSrp={p.individual.inSrp} />
          </button>
          <AccessIcons name={name} enabled={{
            invite: enabled.invite && inviteFor?.id !== id,
            resend: enabled.resend && !invBusy, cancel: enabled.cancel && !invBusy,
            revoke: enabled.revoke && !removeAccess.busy[id] && removeAccess.confirm?.id !== id,
          }} on={{
            invite: () => { expand(id); setInviteFor(f => ({ id, seq: (f?.seq ?? 0) + 1 })); },
            resend: () => { if (inv) void invitationActions.act(inv, 'resend'); },
            cancel: () => { if (inv) void invitationActions.act(inv, 'cancel'); },
            revoke: () => removeAccess.ask(id),
          }} />
        </div>
        {isOpen && (
          <div style={{ paddingLeft: 32, display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <AccountLine line={line} />
            {ctx.roles || <div style={{ fontSize: 12, color: '#a0aec0' }}>No roles</div>}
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
        {inv && invitationActions.errors[inv.id] && <div style={{ color: '#c53030', fontSize: 13, marginTop: 6 }}>{invitationActions.errors[inv.id]}</div>}
      </div>
    );
  };

  return (
    <CollapsibleCard title="Test Roles" open={open} onToggle={() => { setOpen(o => !o); setOpened(true); }} keepBody>
      {(accountsError || invitationsError) && <div role="alert" style={{ color: '#c53030', fontSize: 13, marginBottom: 6 }}>{accountsError || invitationsError}</div>}
      <RolesList cluster={cluster} hidden={false} active={opened} version={listVersion}
        // Just added (Add person): read the list again, and open them where they appear.
        onPick={(p, isNew) => { setPerson(x => ({ id: p.individual.id, isNew, seq: (x?.seq ?? 0) + 1 })); if (isNew) relist(); }}
        row={(p, ctx) => row(p, ctx)} />
    </CollapsibleCard>
  );
}

// The account line, short: the state, then the login email, which gives way first.
function AccountLine({ line }: { line: { text: string; email: string | null } }) {
  return (
    <div style={{ display: 'flex', gap: 4, fontSize: 12, color: '#4a5568', minWidth: 0 }}>
      <span style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>{line.text}</span>
      {line.email && <span title={line.email} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>· {line.email}</span>}
    </div>
  );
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
