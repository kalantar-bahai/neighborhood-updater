'use client';

import { useState } from 'react';
import type { AccountInfo } from '@/lib/clusterNotebook';
import { adminWrite } from '@/lib/apiClient';
import { accountLine, accountRemovedNote, activeAccountCount, findAccounts, removeAccessConfirm } from '@/lib/admin';
import { individualDisplayName } from '@/lib/personName';
import CollapsibleCard from '../CollapsibleCard';
import { useClusterList } from './useClusterList';
import { INPUT, ROW_BTN as BTN } from './styles';

const DANGER: React.CSSProperties = { ...BTN, background: '#c53030', color: 'white', border: '1px solid #c53030' };

const SHOWN = 20;

// The inline "Remove access…" confirm, open on at most one row at a time.
type Confirm = { id: string; endRoles: boolean };

// Who can sign in, in one cluster (spec: admin page, Accounts card). The card is keyed by cluster in AdminClient,
// so switching cluster remounts it. `me` (from /api/admin/clusters) spots the caller's own row, which can't be
// removed. The login email is shown only on these rows; it is never written anywhere else.
export default function AccountsCard({ cluster, me }: { cluster: string; me: { id: string } | null }) {
  const [open, setOpen] = useState(true);
  const { list: accounts, loadError, reload } = useClusterList<AccountInfo>(
    `/api/admin/accounts?cluster=${encodeURIComponent(cluster)}`, 'accounts', "Couldn't load accounts");
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  // Busy and error are per row (keyed by person id), so a reply always reports on its own row.
  const [busy, setBusy] = useState<Record<string, 'remove' | 'restore'>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  // Name or email search; the list shows at most SHOWN rows so it never grows without end.
  const [search, setSearch] = useState('');

  const setBusyFor = (id: string, what: 'remove' | 'restore' | null) =>
    setBusy(b => { const n = { ...b }; if (what) n[id] = what; else delete n[id]; return n; });
  const setErrorFor = (id: string, text: string) =>
    setRowErrors(e => { const n = { ...e }; if (text) n[id] = text; else delete n[id]; return n; });

  const remove = async (a: AccountInfo, endRoles: boolean) => {
    const id = a.individual.id;
    if (busy[id]) return;
    setBusyFor(id, 'remove'); setErrorFor(id, '');
    const { data, error } = await adminWrite('/api/admin/accounts', 'DELETE', { cluster, individualId: id, endRoles }, "Couldn't remove access");
    // false: the person has no enabled account any more (removed meanwhile); the list is out of date.
    const failure = error || (data.removed === false ? 'No active login to remove.' : '');
    const reread = !error;
    if (failure) setErrorFor(id, failure);
    if (reread) { setConfirm(c => (c?.id === id ? null : c)); await reload(); }
    setBusyFor(id, null);
  };

  const restore = async (a: AccountInfo) => {
    const id = a.individual.id;
    if (busy[id]) return;
    setBusyFor(id, 'restore'); setErrorFor(id, '');
    const { data, error } = await adminWrite('/api/admin/accounts', 'PATCH', { cluster, individualId: id, action: 'restore' }, "Couldn't restore access");
    // false: there is no disabled login any more (restored meanwhile, or replaced); the list is out of date.
    const failure = error || (data.restored === false ? 'No removed login to restore.' : '');
    const reread = !error;
    if (failure) setErrorFor(id, failure);
    if (reread) await reload();
    setBusyFor(id, null);
  };

  const confirmView = (a: AccountInfo, c: Confirm) => {
    const id = a.individual.id;
    const rowBusy = !!busy[id];
    return (
      <div style={{ marginTop: 8, padding: 10, border: '1px solid #fed7d7', borderRadius: 6, background: '#fff5f5', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>
          {removeAccessConfirm(individualDisplayName(a.individual))}
        </div>
        <label style={{ fontSize: 14, display: 'flex', gap: 8, alignItems: 'center', minHeight: 44 }}>
          <input type="checkbox" checked={c.endRoles} disabled={rowBusy}
            onChange={e => setConfirm({ id, endRoles: e.target.checked })} style={{ width: 20, height: 20 }} />
          Also end their roles
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" disabled={rowBusy} onClick={() => setConfirm(null)} style={BTN}>Cancel</button>
          <button type="button" disabled={rowBusy} onClick={() => remove(a, c.endRoles)}
            style={{ ...DANGER, opacity: rowBusy ? 0.5 : 1 }}>
            {busy[id] === 'remove' ? 'Removing…' : 'Remove'}
          </button>
        </div>
      </div>
    );
  };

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
              {accountLine(a)}
              {removed && <span style={{ fontSize: 13, fontStyle: 'italic' }}> · {removed}</span>}
            </div>
            {removed ? (
              <div style={{ marginTop: 6 }}>
                <button type="button" disabled={rowBusy} onClick={() => restore(a)} style={BTN}>
                  {busy[id] === 'restore' ? 'Restoring…' : 'Restore access'}
                </button>
              </div>
            ) : isSelf ? null : confirm?.id === id ? confirmView(a, confirm) : (
              <div style={{ marginTop: 6 }}>
                <button type="button" disabled={rowBusy} onClick={() => { setErrorFor(id, ''); setConfirm({ id, endRoles: false }); }} style={BTN}>
                  Remove access…
                </button>
              </div>
            )}
            {rowErrors[id] && <div style={{ color: '#c53030', fontSize: 13, marginTop: 6 }}>{rowErrors[id]}</div>}
          </div>
        );
      })}
    </CollapsibleCard>
  );
}
