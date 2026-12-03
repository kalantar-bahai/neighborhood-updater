'use client';

import { useEffect, useRef, useState } from 'react';
import type { LocalityRead } from '@/lib/clusterNotebook';
import { adminRead } from '@/lib/apiClient';
import { readRow } from '@/lib/srpReads';
import CollapsibleCard from '../CollapsibleCard';
import { ROW_BTN } from './styles';

const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };

// How current our copy of SRP is in one cluster (#264): per locality, the last good read and the last full read of the
// activity rosters, and any read open now. A paused read is shown first and in red: it blocks that locality's reads
// until an administrator resumes or abandons it (from the worker, not here); the closed card's title says so. Read on
// load and on each open; keyed by cluster in AdminClient.
export default function SrpReadsCard({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(false);
  const [reads, setReads] = useState<LocalityRead[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const readSeq = useRef(0);

  const load = async () => {
    const seq = ++readSeq.current;
    const { data, error } = await adminRead(`/api/admin/reads?cluster=${encodeURIComponent(cluster)}`, "Couldn't load the SRP reads");
    if (seq !== readSeq.current) return;
    setLoadError(error);
    if (!error) setReads(data.reads);
  };
  // Read once at the start too, so a paused read shows on the closed card's title. (From a promise callback: load
  // changes state only once its answer is in.)
  useEffect(() => { void Promise.resolve().then(load); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void load();
  };

  const now = new Date();
  const rows = (reads ?? []).map(r => readRow(r, now));
  const ordered = [...rows.filter(r => r.tone === 'paused'), ...rows.filter(r => r.tone !== 'paused')];
  const paused = rows.filter(r => r.tone === 'paused').length;

  return (
    <CollapsibleCard title={paused ? `SRP reads (${paused} paused)` : 'SRP reads'} open={open} onToggle={toggle}
      titleStyle={paused ? { color: '#c53030' } : undefined}>
      {loadError && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{loadError}</span>
          {!reads && <button type="button" onClick={() => void load()} style={ROW_BTN}>Try again</button>}
        </div>
      )}
      {!reads && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {reads && reads.length === 0 && <div style={MUTED}>No reads of SRP recorded for this cluster yet.</div>}
      {ordered.map(r => (
        <div key={r.locality} style={{
          padding: '8px 10px', margin: '6px 0', borderRadius: 6, fontSize: 14,
          ...(r.tone === 'paused' ? { background: '#fff5f5', border: '1px solid #feb2b2' } : { borderTop: '1px solid #edf2f7' }),
        }}>
          <div style={{ fontWeight: 600, color: '#2d3748' }}>{r.locality}</div>
          <div style={MUTED}>Last read: {r.lastRead} · Rosters read in full: {r.rosters}</div>
          {r.note && <div role={r.tone === 'paused' ? 'alert' : undefined} style={{ fontSize: 13, marginTop: 4, color: r.tone === 'ok' ? '#2a4365' : '#9b2c2c' }}>{r.note}</div>}
        </div>
      ))}
    </CollapsibleCard>
  );
}
