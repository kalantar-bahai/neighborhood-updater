'use client';

import { useEffect, useRef, useState } from 'react';
import type { LocalityRead, SrpReadRequest } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { readBlocker, readRow, requestRow, type RequestRow } from '@/lib/srpReads';
import CollapsibleCard from '../CollapsibleCard';
import { BLUE, ROW_BTN } from './styles';

const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };
const ERROR: React.CSSProperties = { color: '#c53030', fontSize: 13 };
// While a read is open and the card is open, read again this often to follow it.
const FOLLOW_MS = 15_000;

type Action = { action: 'request'; locality: string; fullRosters: boolean } | { action: 'resume' | 'abandon'; id: string };

// How current our copy of SRP is in one cluster (#264): per locality, the last good read and the last full read of the
// activity rosters, and any read open now. A paused read is shown first and in red: it blocks that locality's reads
// until it is resumed or abandoned; the closed card's title says so. Since #311 (a stopgap before timed reads, Q77)
// an Administrator can ask for a read here, resume or abandon a paused one, and follow the newest requests.
// cluster-notebook refuses these to anyone else. Read on load and on each open; keyed by cluster in AdminClient.
export default function SrpReadsCard({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(false);
  const [reads, setReads] = useState<LocalityRead[] | null>(null);
  const [requests, setRequests] = useState<SrpReadRequest[]>([]);
  const [loadError, setLoadError] = useState('');
  const [fullRosters, setFullRosters] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState<{ key: string; text: string } | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState('');
  const readSeq = useRef(0);

  const load = async () => {
    const seq = ++readSeq.current;
    const { data, error } = await adminRead(`/api/admin/reads?cluster=${encodeURIComponent(cluster)}`, "Couldn't load the SRP reads");
    if (seq !== readSeq.current) return;
    setLoadError(error);
    if (!error) { setReads(data.reads); setRequests(data.requests ?? []); }
  };
  // Read once at the start too, so a paused read shows on the closed card's title. (From a promise callback: load
  // changes state only once its answer is in.)
  useEffect(() => { void Promise.resolve().then(load); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const following = open && (reads ?? []).some(r => r.openStatus === 'pending' || r.openStatus === 'running');
  useEffect(() => {
    if (!following) return;
    const timer = setInterval(() => { void load(); }, FOLLOW_MS);
    return () => clearInterval(timer);
  }, [following]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void load();
  };

  // key: which row the result belongs to (a locality, or a request id), for the error next to it.
  async function act(key: string, body: Action) {
    setBusy(key);
    setActionError(null);
    setConfirmAbandon('');
    const { error } = await adminWrite('/api/admin/reads', 'POST', { cluster, ...body }, "Couldn't reach the server");
    setBusy('');
    if (error) setActionError({ key, text: error });
    await load();
  }

  const now = new Date();
  // What any waiting read is behind: the worker runs one read at a time.
  const blocker = readBlocker(reads ?? [], requests);
  const sendingSince = (id: string | null) => requests.find(q => q.id === id)?.sendingChangesSince ?? null;
  const rows = (reads ?? []).map(r => ({ ...readRow(r, now, blocker, sendingSince(r.openRequestId)), read: r }));
  const ordered = [...rows.filter(r => r.tone === 'paused'), ...rows.filter(r => r.tone !== 'paused')];
  const paused = rows.filter(r => r.tone === 'paused').length;
  const recent = requests.map(r => requestRow(r, now, blocker));
  // A paused read's Resume and Abandon sit on its locality above; the list offers them only for others (e.g. a failed one).
  const shownAbove = new Set((reads ?? []).map(r => r.openRequestId).filter(Boolean));
  const errorFor = (key: string) => actionError?.key === key ? <div role="alert" style={{ ...ERROR, marginTop: 4 }}>{actionError.text}</div> : null;

  // Resume and Abandon, for a paused read (and Resume for a failed one).
  const resumeAbandon = (id: string, canResume: boolean, canAbandon: boolean) => (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6, alignItems: 'center' }}>
      {canResume && <button type="button" style={{ ...ROW_BTN, ...BLUE }} disabled={busy !== ''} onClick={() => void act(id, { action: 'resume', id })}>Resume</button>}
      {canAbandon && (confirmAbandon === id
        ? <>
            <span style={{ fontSize: 13 }}>Abandon this read?</span>
            <button type="button" style={ROW_BTN} disabled={busy !== ''} onClick={() => void act(id, { action: 'abandon', id })}>Yes, abandon</button>
            <button type="button" style={ROW_BTN} onClick={() => setConfirmAbandon('')}>Cancel</button>
          </>
        : <button type="button" style={ROW_BTN} disabled={busy !== ''} onClick={() => setConfirmAbandon(id)}>Abandon</button>)}
    </div>
  );

  return (
    <CollapsibleCard title={paused ? `SRP reads (${paused} paused)` : 'SRP reads'} open={open} onToggle={toggle}
      titleStyle={paused ? { color: '#c53030' } : undefined}>
      {loadError && (
        <div style={{ ...ERROR, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{loadError}</span>
          {!reads && <button type="button" onClick={() => void load()} style={ROW_BTN}>Try again</button>}
        </div>
      )}
      {!reads && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {reads && reads.length === 0 && <div style={MUTED}>No reads of SRP recorded for this cluster yet.</div>}
      {ordered.map(r => {
        const openRead = r.read.openStatus !== null;
        return (
          <div key={r.locality} style={{
            padding: '8px 10px', margin: '6px 0', borderRadius: 6, fontSize: 14,
            ...(r.tone === 'paused' ? { background: '#fff5f5', border: '1px solid #feb2b2' } : { borderTop: '1px solid #edf2f7' }),
          }}>
            <div style={{ fontWeight: 600, color: '#2d3748' }}>{r.locality}</div>
            <div style={MUTED}>Last read: {r.lastRead} · Rosters read: {r.rostersRead} · in full: {r.rosters}</div>
            {r.rostersHint && <div style={{ ...MUTED, marginTop: 2 }}>{r.rostersHint}</div>}
            {r.note && <div role={r.tone === 'paused' ? 'alert' : undefined} style={{ fontSize: 13, marginTop: 4, color: r.tone === 'ok' ? '#2a4365' : '#9b2c2c' }}>{r.note}</div>}
            {r.read.openStatus === 'paused' && r.read.openRequestId && resumeAbandon(r.read.openRequestId, true, true)}
            {r.read.openStatus === 'paused' && r.read.openRequestId && errorFor(r.read.openRequestId)}
            {!openRead && (
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 }}>
                <button type="button" style={{ ...ROW_BTN, ...BLUE }} disabled={busy !== ''}
                  onClick={() => void act(r.locality, { action: 'request', locality: r.locality, fullRosters: fullRosters[r.locality] === true })}>
                  {busy === r.locality ? 'Asking…' : 'Read from SRP'}
                </button>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#4a5568', minHeight: 44 }}>
                  <input type="checkbox" checked={fullRosters[r.locality] === true}
                    onChange={e => setFullRosters(f => ({ ...f, [r.locality]: e.target.checked }))} />
                  Full rosters
                </label>
              </div>
            )}
            {errorFor(r.locality)}
          </div>
        );
      })}
      {recent.length > 0 && (
        <>
          <div style={{ fontWeight: 600, fontSize: 13, color: '#4a5568', marginTop: 14 }}>Recent requests</div>
          {recent.map(q => <RequestLine key={q.id} q={q} actions={(q.canResume || q.canAbandon) && !shownAbove.has(q.id) ? resumeAbandon(q.id, q.canResume, q.canAbandon) : null} error={shownAbove.has(q.id) ? null : errorFor(q.id)} />)}
        </>
      )}
    </CollapsibleCard>
  );
}

function RequestLine({ q, actions, error }: { q: RequestRow; actions: React.ReactNode; error: React.ReactNode }) {
  const color = q.tone === 'paused' ? '#c53030' : q.tone === 'warn' ? '#9b2c2c' : '#2d3748';
  return (
    <div style={{ padding: '6px 0', borderTop: '1px solid #edf2f7', fontSize: 13 }}>
      <div><span style={{ fontWeight: 600, color }}>{q.status}</span> · {q.locality} · {q.what}</div>
      {q.progress !== undefined && (
        <div aria-hidden style={{ height: 6, background: '#edf2f7', borderRadius: 3, margin: '4px 0', overflow: 'hidden' }}>
          <div style={{ width: `${Math.round(q.progress * 100)}%`, height: '100%', background: '#3182ce' }} />
        </div>
      )}
      {q.detail && <div style={{ color: q.tone === 'ok' ? '#4a5568' : '#9b2c2c' }}>{q.detail}</div>}
      <div style={MUTED}>Asked for {q.when}{q.by ? ` by ${q.by}` : ''}</div>
      {actions}
      {error}
    </div>
  );
}
