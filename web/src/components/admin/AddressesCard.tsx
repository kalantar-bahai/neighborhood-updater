'use client';

import { useEffect, useState } from 'react';
import type { AddressAlias, AddressNameKind } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import CollapsibleCard from '../CollapsibleCard';
import { BLUE, BTN, INPUT, TAG } from './styles';

// Merged street and building spellings for one cluster (person edit stage 4b): "Elmwood St" into "Elm Street" groups
// and suggests them as one. A merge changes no address. Keyed by cluster in AdminClient.

const KIND_LABEL: Record<AddressNameKind, string> = { STREET: 'Street', BUILDING: 'Building' };

export default function AddressesCard({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(false);
  const [aliases, setAliases] = useState<AddressAlias[] | null>(null);
  const [kind, setKind] = useState<AddressNameKind>('STREET');
  const [alias, setAlias] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const url = `/api/admin/address-merges?cluster=${encodeURIComponent(cluster)}`;
  useEffect(() => {
    if (!open || aliases !== null) return;
    let live = true;
    void adminRead(url, "Couldn't load the merged names").then(({ data, error }) => {
      if (!live) return;
      if (error) setError(error); else setAliases(data.aliases);
    });
    return () => { live = false; };
  }, [open, aliases, url]);

  const reload = async () => {
    const { data, error } = await adminRead(url, "Couldn't load the merged names");
    if (error) setError(error); else setAliases(data.aliases);
  };

  const merge = async () => {
    if (busy || !alias.trim() || !name.trim()) return;
    setBusy(true); setError('');
    const { error } = await adminWrite('/api/admin/address-merges', 'POST', { cluster, kind, alias, name }, "Couldn't merge the names");
    if (error) setError(error); else { setAlias(''); setName(''); }
    await reload();
    setBusy(false);
  };
  const undo = async (a: AddressAlias) => {
    if (busy) return;
    setBusy(true); setError('');
    const { error } = await adminWrite('/api/admin/address-merges', 'DELETE', { cluster, kind: a.kind, alias: a.aliasName }, "Couldn't undo the merge");
    if (error) setError(error);
    await reload();
    setBusy(false);
  };

  return (
    <CollapsibleCard title="Addresses" open={open} onToggle={() => setOpen(o => !o)}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {aliases === null && !error && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
        {aliases !== null && aliases.length === 0 && <div className="pd-muted">No merged names.</div>}
        {aliases !== null && aliases.length > 0 && (
          <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
            {aliases.map((a, i) => (
              <div key={`${a.kind}:${a.aliasKey}`} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 4px 4px 12px', borderTop: i > 0 ? '1px solid #edf2f7' : undefined }}>
                <span style={TAG}>{KIND_LABEL[a.kind]}</span>
                <span style={{ flexGrow: 1, fontSize: 14 }}>{a.aliasName} → <strong>{a.name}</strong></span>
                <button type="button" disabled={busy} onClick={() => undo(a)} aria-label={`Undo ${a.aliasName} → ${a.name}`} style={{ ...BTN, minHeight: 36 }}>Undo</button>
              </div>
            ))}
          </div>
        )}
        {aliases !== null && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <select value={kind} disabled={busy} onChange={e => setKind(e.target.value as AddressNameKind)} aria-label="Kind" style={{ ...INPUT, width: 'auto' }}>
              <option value="STREET">Street</option>
              <option value="BUILDING">Building</option>
            </select>
            <input value={alias} disabled={busy} onChange={e => setAlias(e.target.value)} placeholder="Merge" aria-label="Merge" autoComplete="off" style={INPUT} />
            <input value={name} disabled={busy} onChange={e => setName(e.target.value)} placeholder="into" aria-label="into" autoComplete="off" style={INPUT} />
            <button type="button" disabled={busy || !alias.trim() || !name.trim()} onClick={merge}
              style={{ ...BTN, ...BLUE, alignSelf: 'flex-start', opacity: busy || !alias.trim() || !name.trim() ? 0.5 : 1 }}>{busy ? 'Saving…' : 'Merge'}</button>
          </div>
        )}
        {error && <div role="alert" style={{ color: '#c53030', fontSize: 13 }}>{error}</div>}
      </div>
    </CollapsibleCard>
  );
}
