'use client';

import { useEffect, useRef, useState } from 'react';
import type { LocalityRead, SrpReadGroup, SrpReadLocality, SrpReadRequest } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { askText, countAll, byName, canAsk, firstChoice, firstReadsText, groupRow, HAND_MADE_TEXT, lastReadLine, NOT_OPEN_TEXT, openRead, READ_CHOICES, readBlocker, readRow, requestRow, type ReadChoice, refusalLines, type RequestRow } from '@/lib/srpReads';
import CollapsibleCard from '../CollapsibleCard';
import { BLUE, INPUT, ROW_BTN, SMALL_ACTION } from './styles';

const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };
const ERROR: React.CSSProperties = { color: '#c53030', fontSize: 13 };
const FIELD: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8 };
const LABEL: React.CSSProperties = { width: 64, flexShrink: 0, fontSize: 13, color: '#4a5568' };
const MENU: React.CSSProperties = { ...INPUT, flex: 1, minWidth: 0, maxWidth: 320 };
// The button under the menus names its locality, so a long name wraps.
const ASK: React.CSSProperties = { ...SMALL_ACTION, ...BLUE, height: 'auto', minHeight: 32, padding: '5px 10px', whiteSpace: 'normal', textAlign: 'left', maxWidth: '100%', alignSelf: 'flex-start' };
// Apart from it and quiet, so it isn't taken for the menus' button (#480).
const TEXT_ACTION: React.CSSProperties = { border: 'none', background: 'none', padding: 0, minHeight: 32, fontSize: 13, color: '#2b6cb0', textDecoration: 'underline', cursor: 'pointer' };
// While a read is open and the card is open, read again this often to follow it.
const FOLLOW_MS = 15_000;

// The Locality menu's last choice (not a name: those are never empty).
const ALL = '';
// The message under the menus' button belongs to it, as a request id does to its own row.
const START = 'start';
const CLUSTER = 'cluster';

const isOpen = (status: string) => status === 'pending' || status === 'running';

type Action = { action: 'cluster' } | { action: 'request'; what: ReadChoice; locality?: string; all?: boolean } | { action: 'resume' | 'abandon' | 'cancel'; id: string };

// Reads of SRP in one cluster (#264, #311; menus since #468, owner 2026-12-18): paused reads first, in red (they block
// that locality's reads until resumed or abandoned; the closed card's title says so); then which locality (or all, one after another) and what to read, when it was last read, and the button;
// then, apart, the update of the cluster and locality details; then the newest requests. cluster-notebook refuses reads to anyone but an Administrator. Read on load and on each open; keyed
// by cluster in AdminClient.
// leftOutAt: the localities with records left out still open, which a finished read's "3 left out" opens (#488).
export default function SrpReadsCard({ cluster, leftOutAt, onShowLeftOut, onReadDone }: {
  cluster: string; leftOutAt: string[]; onShowLeftOut: (locality: string) => void; onReadDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reads, setReads] = useState<LocalityRead[] | null>(null);
  const [requests, setRequests] = useState<SrpReadRequest[]>([]);
  const [loadError, setLoadError] = useState('');
  const [localities, setLocalities] = useState<SrpReadLocality[]>([]);
  // The cluster's newest reads of all localities (#554), each one group row.
  const [groups, setGroups] = useState<SrpReadGroup[]>([]);
  // null: not chosen yet (firstChoice).
  const [chosen, setChosen] = useState<string | null>(null);
  const [what, setWhat] = useState<ReadChoice>('EVERYTHING');
  const [note, setNote] = useState('');
  // What a read of all localities left out, said under the note.
  const [skippedNote, setSkippedNote] = useState<string[]>([]);
  // What a read of all localities would do (#559, #561), for the plan it was read for: its first reads, how many it
  // asks for, and what it skips, in the card's words.
  const [plan, setPlan] = useState<{ key: string; firstReads: number; asks: number; skipped: string[] } | null>(null);
  const [busy, setBusy] = useState('');
  const [actionError, setActionError] = useState<{ key: string; text: string } | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState('');
  const readSeq = useRef(0);
  // The finished requests at the last load: a new one may have left records out, or brought some in.
  const doneIds = useRef<string | null>(null);

  const load = async () => {
    const seq = ++readSeq.current;
    const { data, error } = await adminRead(`/api/admin/reads?cluster=${encodeURIComponent(cluster)}`, "Couldn't load the SRP reads");
    if (seq !== readSeq.current) return;
    setLoadError(error);
    if (!error) {
      const done = ((data.requests ?? []) as SrpReadRequest[]).filter(r => r.status === 'done').map(r => r.id).join();
      if (doneIds.current !== null && done !== doneIds.current) onReadDone();
      doneIds.current = done;
      setReads(data.reads); setRequests(data.requests ?? []); setLocalities(data.localities ?? []); setGroups(data.groups ?? []);
      setChosen(c => c ?? firstChoice(data.localities ?? []) ?? null);
    }
  };
  // Read once at the start too, so a paused read shows on the closed card's title. (From a promise callback: load
  // changes state only once its answer is in.)
  useEffect(() => { void Promise.resolve().then(load); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const following = open && (requests.some(r => isOpen(r.status)) || localities.some(l => l.openRequest && isOpen(l.openRequest.status)) || groups.some(g => !g.done));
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

  // key: what the result belongs to (START, CLUSTER, or a request id), for the error next to it.
  async function act(key: string, body: Action) {
    setBusy(key);
    setActionError(null);
    setNote('');
    setSkippedNote([]);
    setConfirmAbandon('');
    const { data, error } = await adminWrite('/api/admin/reads', 'POST', { cluster, ...body }, "Couldn't reach the server");
    setBusy('');
    if (error) setActionError({ key, text: error });
    const refused: { locality: string; error: string }[] = data?.refused ?? [];
    if (refused.length) setActionError({ key, text: refusalLines(refused).join(' ') });
    if (data?.asked?.length) setNote(`Asked for: ${data.asked.join(', ')}.`);
    setSkippedNote(data?.skipped ?? []);
    await load();
  }

  const now = new Date();
  // What any waiting read is behind: the worker runs one read at a time. Each locality's open request carries whether
  // its pause holds every read (#554).
  const blocker = readBlocker(localities.map(l => openRead(l, reads ?? [])), [...requests, ...localities.flatMap(l => l.openRequest ? [l.openRequest] : [])]);
  const rowOf = (l: SrpReadLocality) => readRow(openRead(l, reads ?? []), now, blocker, l.openRequest?.sendingChangesSince ?? null);
  const held = localities.filter(l => l.openRequest?.status === 'paused').map(l => ({ ...rowOf(l), id: l.openRequest!.id }));
  const groupRows = groups.map(g => groupRow(g, now));
  const recent = requests.map(r => requestRow(r, now, blocker, localities.find(l => l.locality === r.locality)?.lastCount));
  // A paused read's Resume and Abandon sit in its box above; the list offers them only for others (e.g. a failed one).
  const shownAbove = new Set(held.map(r => r.id));

  // The menus: every locality, whatever is to be read. One that can't be read can only be counted.
  const options = byName(localities);
  const pick = chosen === ALL && options.length > 1 ? ALL : options.find(l => l.locality === chosen)?.locality ?? firstChoice(localities);
  const one = options.find(l => l.locality === pick);
  // All localities and a read: cluster-notebook's plan says what it would ask for and skip, and how many are first
  // reads. Read again when the open reads change, as they change what it would file. A failed read of it shows no lines.
  // A count of all localities is the app's own: every one without a request open.
  const planKey = reads && !one && what !== 'COUNT'
    ? [what, ...localities.map(l => l.openRequest?.id ?? ''), ...groups.map(g => `${g.id}:${g.done}`)].join('|') : null;
  useEffect(() => {
    if (!planKey) return;
    let live = true;
    void adminRead(`/api/admin/reads?cluster=${encodeURIComponent(cluster)}&plan=${what}`, '').then(({ data, error }) => {
      if (live && !error && typeof data?.firstReads === 'number') {
        setPlan({ key: planKey, firstReads: data.firstReads, asks: data.asks ?? 0, skipped: data.skipped ?? [] });
      }
    });
    return () => { live = false; };
  }, [planKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const planned = planKey && plan?.key === planKey ? plan : null;
  const firstReads = firstReadsText(planned?.firstReads ?? null);
  const counting = !one && what === 'COUNT' ? countAll(localities) : null;
  // Why the button is off, or what All leaves out.
  const oneRow = one?.openRequest ? rowOf(one) : null;
  const why = one
    ? oneRow ? oneRow.tone === 'paused' ? 'Resume or abandon its read first.' : oneRow.note
      : !canAsk(one, what) ? NOT_OPEN_TEXT
      : what !== 'COUNT' && one.handMadePlaces.length > 0 ? HAND_MADE_TEXT : null
    : (counting ? counting.ask.length : planned?.asks ?? 1) === 0 ? 'Nothing to ask for.' : null;
  const skipped = counting ? (counting.open.length > 0 ? [`Skipped, already asked for: ${counting.open.join(', ')}.`] : [])
    : planned?.skipped ?? [];
  // Asks SRP for the cluster's localities and what changed (owner 2026-12-18); new ones show once it is done.
  const clusterOpen = requests.some(r => r.kind === 'LOCALITY_IMPORT' && (isOpen(r.status) || r.status === 'paused'));
  const choose = (change: () => void) => { change(); setNote(''); setSkippedNote([]); setActionError(null); };
  const errorFor = (key: string) => actionError?.key === key ? <div role="alert" style={{ ...ERROR, marginTop: 4 }}>{actionError.text}</div> : null;

  // For a waiting request: one tap, as nothing has started and it can be asked for again (#481).
  const cancel = (q: RequestRow) => (
    <button type="button" aria-label={`Cancel: ${[q.locality, q.what].filter(Boolean).join(' · ')}`} disabled={busy !== ''}
      onClick={() => void act(q.id, { action: 'cancel', id: q.id })} style={{ ...SMALL_ACTION, marginTop: 4, opacity: busy !== '' ? 0.5 : 1 }}>
      Cancel
    </button>
  );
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
    <CollapsibleCard title={held.length ? `SRP reads (${held.length} paused)` : 'SRP reads'} open={open} onToggle={toggle}
      titleStyle={held.length ? { color: '#c53030' } : undefined}>
      {loadError && (
        <div style={{ ...ERROR, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{loadError}</span>
          {!reads && <button type="button" onClick={() => void load()} style={ROW_BTN}>Try again</button>}
        </div>
      )}
      {!reads && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {reads && localities.length === 0 && <div style={MUTED}>No localities.</div>}
      {held.map(r => (
        <div key={r.id} style={{
          padding: '8px 10px', margin: '6px 0', borderRadius: 6, fontSize: 14,
          background: '#fff5f5', border: '1px solid #feb2b2',
        }}>
          <div style={{ fontWeight: 600, color: '#2d3748' }}>{r.locality}</div>
          <div role="alert" style={{ fontSize: 13, marginTop: 4, color: '#9b2c2c' }}>{r.note}</div>
          {resumeAbandon(r.id, true, true)}
          {errorFor(r.id)}
        </div>
      ))}
      {reads && pick !== undefined && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '6px 0' }}>
          <label style={FIELD}>
            <span style={LABEL}>Locality</span>
            <select value={pick} disabled={busy !== ''} onChange={e => { const v = e.target.value; choose(() => setChosen(v)); }} style={MENU}>
              {options.map(l => <option key={l.locality} value={l.locality}>{l.locality}</option>)}
              {options.length > 1 && <option value={ALL}>All localities</option>}
            </select>
          </label>
          <label style={FIELD}>
            <span style={LABEL}>Read</span>
            <select value={what} disabled={busy !== ''} onChange={e => { const v = e.target.value as ReadChoice; choose(() => setWhat(v)); }} style={MENU}>
              {READ_CHOICES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          <div style={MUTED}>{lastReadLine(reads, one ? one.locality : null, now)}</div>
          {/* Once asked, the note says it; the reasons come back with the next choice. */}
          {!note && why && <div style={MUTED}>{why}</div>}
          {!note && skipped.map(line => <div key={String(line)} style={MUTED}>{line}</div>)}
          {!note && firstReads && <div style={MUTED}>{firstReads}</div>}
          <button type="button" disabled={busy !== '' || why !== null} style={{ ...ASK, opacity: busy !== '' || why !== null ? 0.5 : 1 }}
            onClick={() => void act(START, { action: 'request', what, ...(one ? { locality: one.locality } : { all: true }) })}>
            {busy === START ? 'Asking…' : askText(one ? one.locality : null, what)}
          </button>
          {note && <div role="status" style={{ fontSize: 13, color: '#276749' }}>{note}</div>}
          {skippedNote.map(line => <div key={line} style={MUTED}>{line}</div>)}
          {errorFor(START)}
        </div>
      )}
      {reads && (
        <div style={{ borderTop: '1px solid #e2e8f0', marginTop: 8, paddingTop: 4 }}>
          <button type="button" disabled={busy !== '' || clusterOpen} onClick={() => void act(CLUSTER, { action: 'cluster' })}
            style={{ ...TEXT_ACTION, ...(busy !== '' || clusterOpen ? { color: '#a0aec0', cursor: 'default' } : {}) }}>
            Update cluster and locality details
          </button>
          {errorFor(CLUSTER)}
        </div>
      )}
      {recent.length + groupRows.length > 0 && (
        <>
          <div style={{ fontWeight: 600, fontSize: 13, color: '#4a5568', marginTop: 14 }}>Recent requests</div>
          {/* A read of all localities: its progress; each locality's own row below keeps its buttons. */}
          {groupRows.map(q => <RequestLine key={q.id} q={q} actions={null} error={null} />)}
          {recent.map(q => <RequestLine key={q.id} q={q} onLeftOut={q.locality && leftOutAt.includes(q.locality) ? () => onShowLeftOut(q.locality!) : undefined} actions={q.canCancel ? cancel(q) : (q.canResume || q.canAbandon) && !shownAbove.has(q.id) ? resumeAbandon(q.id, q.canResume, q.canAbandon) : null} error={shownAbove.has(q.id) ? null : errorFor(q.id)} />)}
        </>
      )}
    </CollapsibleCard>
  );
}

function RequestLine({ q, onLeftOut, actions, error }: { q: RequestRow; onLeftOut?: () => void; actions: React.ReactNode; error: React.ReactNode }) {
  const color = q.tone === 'paused' ? '#c53030' : q.tone === 'warn' ? '#9b2c2c' : '#2d3748';
  return (
    <div style={{ padding: '6px 0', borderTop: '1px solid #edf2f7', fontSize: 13 }}>
      <div><span style={{ fontWeight: 600, color }}>{q.status}</span>{q.locality && ` · ${q.locality}`} · {q.what}</div>
      {q.progress !== undefined && (
        <div aria-hidden style={{ height: 6, background: '#edf2f7', borderRadius: 3, margin: '4px 0', overflow: 'hidden' }}>
          <div style={{ width: `${Math.round(q.progress * 100)}%`, height: '100%', background: '#3182ce' }} />
        </div>
      )}
      {q.detail && <div style={{ color: q.tone === 'ok' ? '#4a5568' : '#9b2c2c' }}>{q.detail}</div>}
      {q.leftOut && (onLeftOut
        ? <button type="button" onClick={onLeftOut} style={TEXT_ACTION}>{q.leftOut} left out</button>
        : <div style={{ color: '#4a5568' }}>{q.leftOut} left out</div>)}
      <div style={MUTED}>Asked for {q.when}{q.by ? ` by ${q.by}` : ''}</div>
      {actions}
      {error}
    </div>
  );
}
