'use client';

import { useRef, useState } from 'react';
import type { SrpPersonMissing } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { missingConfirm, missingRow } from '@/lib/srpMissing';
import CollapsibleCard from '../CollapsibleCard';
import { ROW_BTN, TAG } from './styles';

const DANGER: React.CSSProperties = { ...ROW_BTN, background: '#c53030', color: 'white', border: '1px solid #c53030' };

// People a read of SRP no longer listed and who weren't found elsewhere in the cluster (#319, owner's Q133). A review
// list, so the card starts collapsed and reads on each open. Keyed by cluster in AdminClient. Each row says where they
// were, when SRP last had them and what links to them here; Delete… when cluster-notebook allows it, else why not.
// "Moved out" (MOVED_OUT) comes later as a second action beside Delete….
export default function SrpMissingCard({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<SrpPersonMissing[] | null>(null);
  const [loadError, setLoadError] = useState('');
  // The inline "Delete…" confirm (one row at a time), the row being deleted, and per-row refusals.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  // Latest read; an older read never overwrites a newer one.
  const readSeq = useRef(0);

  const load = async () => {
    const seq = ++readSeq.current;
    setLoadError('');
    const { data, error } = await adminRead(`/api/admin/srp-missing?cluster=${encodeURIComponent(cluster)}`, "Couldn't load this list");
    if (seq !== readSeq.current) return;
    if (error) { setLoadError(error); return; }
    setPeople(data.people);
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void load();
  };

  const clearError = (id: string) => setRowErrors(e => { const n = { ...e }; delete n[id]; return n; });

  const remove = async (id: string) => {
    if (deleting) return;
    setDeleting(id);
    clearError(id);
    const { error } = await adminWrite('/api/admin/srp-missing', 'POST', { cluster, individualId: id, outcome: 'DELETED' }, "Couldn't delete this person");
    setConfirming(null);
    if (error) setRowErrors(e => ({ ...e, [id]: error }));
    await load();
    setDeleting(null);
  };

  const now = new Date();
  const title = people ? `Possibly deleted in SRP (${people.length})` : 'Possibly deleted in SRP';

  return (
    <CollapsibleCard title={title} open={open} onToggle={toggle}>
      {loadError && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{loadError}</span>
          {!people && <button type="button" onClick={() => void load()} style={ROW_BTN}>Try again</button>}
        </div>
      )}
      {!people && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {people && people.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>Every recent SRP read still lists everyone here.</div>}
      {people && people.length > 0 && (
        <div style={{ fontSize: 12, color: '#718096', marginBottom: 4 }}>
          A recent SRP read no longer listed these people, and they weren&apos;t found elsewhere in the cluster. They may have been deleted in SRP.
        </div>
      )}
      {people && people.map(p => {
        const r = missingRow(p, now);
        const [question, detail] = missingConfirm(r.name);
        const busy = deleting === r.id;
        return (
          <div key={r.id} style={{ padding: '8px 0', borderTop: '1px solid #edf2f7', fontSize: 14, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <div><span style={{ fontWeight: 600 }}>{r.name}</span>{r.place && <span style={{ color: '#4a5568' }}> · {r.place}</span>}</div>
            <div style={{ fontSize: 12, color: '#718096' }}>{r.seen}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{r.links.map(l => <span key={l} style={TAG}>{l}</span>)}</div>
            {r.refusal ? (
              <div style={{ fontSize: 12, color: '#718096' }}>{r.refusal}</div>
            ) : confirming === r.id ? (
              <div style={{ marginTop: 4, padding: 10, border: '1px solid #fed7d7', borderRadius: 6, background: '#fff5f5', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontWeight: 600 }}>{question}</div>
                <div style={{ fontSize: 13, color: '#4a5568' }}>{detail}</div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" disabled={busy} onClick={() => setConfirming(null)} style={ROW_BTN}>Cancel</button>
                  <button type="button" disabled={busy} onClick={() => void remove(r.id)} style={{ ...DANGER, opacity: busy ? 0.5 : 1 }}>{busy ? 'Deleting…' : 'Delete'}</button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                <button type="button" disabled={!!deleting} onClick={() => { clearError(r.id); setConfirming(r.id); }} style={ROW_BTN}>Delete…</button>
              </div>
            )}
            {rowErrors[r.id] && <div role="alert" style={{ color: '#c53030', fontSize: 13 }}>{rowErrors[r.id]}</div>}
          </div>
        );
      })}
    </CollapsibleCard>
  );
}
