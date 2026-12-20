import { useEffect, useState } from 'react';
import type { PersonSrpActivities } from '@/lib/clusterNotebook';
import { canRetrySrpCheck, srpActivityEntries, srpBookLines, srpEmptyText, srpGaveUpText, srpStatusText } from '@/lib/srpActivities';
import { followSrpCheck, type SrpFollow } from '@/lib/srpCheckFollow';
import { apiFetch } from '@/lib/apiClient';

// A person's activities as SRP lists them (#323), beyond those from the lists we read. Mounted only when the
// person's activities are opened, so SRP is asked only then (coordinator, 2026-12-06): once, and then only read every
// 15 s until it is done, not found or failed, for at most a few minutes (#368). Asking again while polling queued each
// failed check again, and logged the worker in to SRP every 30 s. Try again, after a failure, asks once more.

async function fetchCheck(init: RequestInit, url: string, fallback: string): Promise<SrpFollow> {
  try {
    const res = await apiFetch(url, init);
    const data = await res.json().catch(() => ({}));
    return res.ok ? { s: (data.srpActivities ?? null) as PersonSrpActivities | null, error: null, gaveUp: false }
      : { s: null, error: data.error || fallback, gaveUp: false };
  } catch {
    return { s: null, error: "Couldn't reach the server.", gaveUp: false };
  }
}
const askCheck = (individualId: string) => fetchCheck({
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ individualId }),
}, '/api/person-srp-activities', "Couldn't check SRP.");
const readCheck = (individualId: string) =>
  fetchCheck({}, `/api/person-srp-activities?individualId=${encodeURIComponent(individualId)}`, "Couldn't check SRP.");

export function SrpActivities({ individualId, inSrp, ownActivityIds }: {
  individualId: string; inSrp: boolean;
  // Activities already listed from our own lists, left out here.
  ownActivityIds: string[];
}) {
  const [state, setState] = useState<SrpFollow>({ s: null, error: null, gaveUp: false });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!inSrp) return;
    let live = true;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    void followSrpCheck({
      ask: () => askCheck(individualId), read: () => readCheck(individualId),
      wait: ms => new Promise<void>(done => { const t = setTimeout(() => { timers.delete(t); done(); }, ms); timers.add(t); }),
      now: () => Date.now(), live: () => live, show: setState,
    });
    return () => { live = false; timers.forEach(clearTimeout); };
  }, [individualId, inSrp, attempt]);

  // After a failure, show Try again once cluster-notebook's cooldown is over (re-render then, for the button).
  const [, setTick] = useState(0);
  const retryAfter = state.s?.status === 'FAILED' ? state.s.retryAfter ?? null : null;
  useEffect(() => {
    if (!retryAfter) return;
    const ms = Date.parse(retryAfter) - Date.now();
    if (ms <= 0) return;
    const t = setTimeout(() => setTick(n => n + 1), ms + 500);
    return () => clearTimeout(t);
  }, [retryAfter]);

  const tryAgain = () => { setState({ s: null, error: null, gaveUp: false }); setAttempt(a => a + 1); };
  const again = (
    <button type="button" onClick={tryAgain}
      style={{ background: 'none', border: 'none', padding: 0, fontSize: 12, color: '#2b6cb0', cursor: 'pointer' }}>Try again</button>
  );
  const muted = { fontSize: 12, color: '#718096' } as const;
  if (!inSrp) return <div style={muted}>Not in SRP yet, so SRP has no activities for them.</div>;
  if (state.error) {
    return (
      <div role="alert" style={{ fontSize: 12, color: '#9b2c2c', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span>{state.error}</span>
        {again}
      </div>
    );
  }
  const now = new Date();
  const s = state.s;
  const entries = s?.status === 'DONE' ? srpActivityEntries(s.entries, new Set(ownActivityIds), now) : [];
  // Their own Books and Courses records (#363), beyond those an activity keeps.
  const books = s?.status === 'DONE' ? srpBookLines(s.books) : [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={muted} aria-live="polite">
        {state.gaveUp ? srpGaveUpText : srpStatusText(s, now)}
        {canRetrySrpCheck(s, now) && <> {again}</>}
      </div>
      {s?.status === 'DONE' && entries.length === 0 && books.length === 0 && <div style={muted}>{srpEmptyText(s.entries.length, s.books.length)}</div>}
      {entries.map(e => (
        <div key={e.key} style={{ fontSize: 12, color: '#2d3748' }}>
          {e.lines.map((l, i) => <div key={i}>{l}</div>)}
          {e.note && <div style={{ color: '#744210' }}>{e.note}</div>}
        </div>
      ))}
      {books.length > 0 && <div style={{ ...muted, marginTop: 4 }}>Books and Courses</div>}
      {books.map(b => (
        <div key={b.key} style={{ fontSize: 12, color: '#2d3748' }}>
          <div>{b.line}</div>
          {b.title && <div style={muted}>{b.title}</div>}
        </div>
      ))}
    </div>
  );
}
