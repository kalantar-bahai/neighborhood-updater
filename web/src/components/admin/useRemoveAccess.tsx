import { useState } from 'react';
import { adminWrite } from '@/lib/apiClient';
import { removeAccessConfirm } from '@/lib/admin';
import { revealOnOpen } from '@/lib/reveal';
import { ROW_BTN as BTN } from './styles';

const DANGER: React.CSSProperties = { ...BTN, background: '#c53030', color: 'white', border: '1px solid #c53030' };

// The inline "Remove access…" confirm, open on at most one row at a time.
type Confirm = { id: string; endRoles: boolean };

// Remove access (the Accounts card and Test Roles): the inline confirm with "Also end their roles", then the request.
// Busy, error and warning are per person id, so a reply always reports on its own row. reload re-reads after a reply.
export function useRemoveAccess(cluster: string, reload: () => Promise<unknown>) {
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState<Record<string, true>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<Record<string, string>>({});

  const setBusyFor = (id: string, on: boolean) =>
    setBusy(b => { const n = { ...b }; if (on) n[id] = true; else delete n[id]; return n; });
  const setText = (set: typeof setErrors) => (id: string, text: string) =>
    set(e => { const n = { ...e }; if (text) n[id] = text; else delete n[id]; return n; });
  const setErrorFor = setText(setErrors);
  const setWarningFor = setText(setWarnings);

  const ask = (id: string) => { setErrorFor(id, ''); setConfirm({ id, endRoles: false }); };

  const remove = async (id: string, endRoles: boolean) => {
    if (busy[id]) return;
    setBusyFor(id, true); setErrorFor(id, ''); setWarningFor(id, '');
    const { data, error } = await adminWrite('/api/admin/accounts', 'DELETE', { cluster, individualId: id, endRoles }, "Couldn't remove access");
    // false: the person has no enabled account any more (removed meanwhile); the list is out of date.
    const failure = error || (data.removed === false ? 'No active login to remove.' : '');
    if (failure) setErrorFor(id, failure);
    // LOGIN_NOT_DELETED: access is removed, but the login must be deleted by hand.
    if (!error && data.warning) setWarningFor(id, data.warning);
    if (!error) { setConfirm(c => (c?.id === id ? null : c)); await reload(); }
    setBusyFor(id, false);
  };

  // The confirm, for the row whose id it is open on.
  const confirmView = (id: string, name: string) => {
    if (confirm?.id !== id) return null;
    const rowBusy = !!busy[id];
    return (
      <div ref={revealOnOpen} style={{ marginTop: 8, padding: 10, border: '1px solid #fed7d7', borderRadius: 6, background: '#fff5f5', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{removeAccessConfirm(name)}</div>
        <label style={{ fontSize: 14, display: 'flex', gap: 8, alignItems: 'center', minHeight: 44 }}>
          <input type="checkbox" checked={confirm.endRoles} disabled={rowBusy}
            onChange={e => setConfirm({ id, endRoles: e.target.checked })} style={{ width: 20, height: 20 }} />
          Also end their roles
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" disabled={rowBusy} onClick={() => setConfirm(null)} style={BTN}>Cancel</button>
          <button type="button" disabled={rowBusy} onClick={() => remove(id, confirm.endRoles)}
            style={{ ...DANGER, opacity: rowBusy ? 0.5 : 1 }}>
            {rowBusy ? 'Removing…' : 'Remove'}
          </button>
        </div>
      </div>
    );
  };

  // The row's warning and error, under it.
  const notes = (id: string) => (
    <>
      {warnings[id] && <div style={{ color: '#975a16', background: '#fffff0', border: '1px solid #f6e05e', borderRadius: 6, padding: '6px 8px', fontSize: 13, marginTop: 6 }}>{warnings[id]}</div>}
      {errors[id] && <div style={{ color: '#c53030', fontSize: 13, marginTop: 6 }}>{errors[id]}</div>}
    </>
  );

  return { confirm, ask, busy, confirmView, notes };
}
