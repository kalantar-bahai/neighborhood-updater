'use client';

import { PersonName } from '../PersonName';
import { useState } from 'react';
import type { AccountInfo, AdminPerson } from '@/lib/clusterNotebook';
import { accountDetail, accountInvitePerson, accountRemovedNote, activeAccountCount, findAccounts } from '@/lib/admin';
import { useRemoveAccess } from './useRemoveAccess';
import { individualDisplayName } from '@/lib/personName';
import CollapsibleCard from '../CollapsibleCard';
import { useClusterList } from './useClusterList';
import { INPUT, ROW_BTN as BTN } from './styles';

const SHOWN = 20;

// Who can sign in, in one cluster (spec: admin page, Accounts card). The card is keyed by cluster in AdminClient,
// so switching cluster remounts it. `me` (from /api/admin/clusters) spots the caller's own row, which can't be
// removed. The login email is shown only on these rows; it is never written anywhere else. A removed login was deleted
// in Clerk, so its row offers Invite…, which hands the person to the Invite card (as No account yet does).
export default function AccountsCard({ cluster, me, onInvite }: { cluster: string; me: { id: string } | null; onInvite: (p: AdminPerson) => void }) {
  const [open, setOpen] = useState(true);
  const { list: accounts, loadError, reload } = useClusterList<AccountInfo>(
    `/api/admin/accounts?cluster=${encodeURIComponent(cluster)}`, 'accounts', "Couldn't load accounts");
  const { confirm, ask, busy, confirmView, notes } = useRemoveAccess(cluster, reload);
  // Name or email search; the list shows at most SHOWN rows so it never grows without end.
  const [search, setSearch] = useState('');

  const found = accounts && accounts.length > 0 ? findAccounts(accounts, search, SHOWN) : null;
  const title = accounts ? `Accounts (${activeAccountCount(accounts)})` : 'Accounts';

  return (
    <CollapsibleCard
      title={title}
      open={open}
      onToggle={() => setOpen(o => !o)}
    >
      {loadError && <div style={{ color: '#c53030', fontSize: 13 }}>{loadError}</div>}
      {!accounts && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {accounts && accounts.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No accounts in this cluster.</div>}
      {accounts && accounts.length > 0 && (
        <input type="search" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by name or email…" aria-label="Search accounts" style={{ ...INPUT, marginBottom: 6 }} />
      )}
      {found && found.matched === 0 && <div style={{ fontSize: 13, color: '#718096' }}>No accounts match.</div>}
      {found && found.matched > found.shown.length && (
        <div style={{ fontSize: 12, color: '#718096' }}>Showing {found.shown.length} of {found.matched}. Search to find others.</div>
      )}
      {found && found.shown.map(a => {
        const id = a.individual.id;
        const rowBusy = !!busy[id];
        const removed = accountRemovedNote(a);
        // Confirmed with cluster-notebook 2026-11-24: removeAccess on yourself throws SELF_LOCKOUT, so your own
        // row has no "Remove access…". Without `me` every row shows it and the backend still refuses.
        const isSelf = id === me?.id;
        // Confirmed with cluster-notebook 2026-11-24: at most one account per person (replace re-points it), so rows key by individual.id.
        return (
          <div key={id} style={{ padding: '8px 0', borderTop: '1px solid #edf2f7' }}>
            <div style={{ fontSize: 14, color: removed ? '#a0aec0' : undefined }}>
              <PersonName name={individualDisplayName(a.individual)} inSrp={a.individual.inSrp} />
              {accountDetail(a) && ` · ${accountDetail(a)}`}
              {removed && <span style={{ fontSize: 13, fontStyle: 'italic' }}> · {removed}</span>}
            </div>
            {removed ? (
              <div style={{ marginTop: 6 }}>
                <button type="button" onClick={() => onInvite(accountInvitePerson(a))} style={BTN}>Invite…</button>
              </div>
            ) : isSelf ? null : confirm?.id === id ? confirmView(id, individualDisplayName(a.individual)) : (
              <div style={{ marginTop: 6 }}>
                <button type="button" disabled={rowBusy} onClick={() => ask(id)} style={BTN}>
                  Remove access…
                </button>
              </div>
            )}
            {notes(id)}
          </div>
        );
      })}
    </CollapsibleCard>
  );
}
