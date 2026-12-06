import { useEffect, useState } from 'react';
import type { PersonSrpActivities } from '@/lib/clusterNotebook';
import { srpActivityEntries, srpCheckPending, srpEmptyText, srpStatusText } from '@/lib/srpActivities';

// A person's activities as SRP lists them (#323), beyond those from the lists we read. Asked for only when an
// Administrator presses "Check SRP" (owner, 2026-12-06, #327); while the check waits or runs it asks again every 15 s. cluster-notebook returns the last answer for 6 hours instead of asking SRP again.
const POLL_MS = 15_000;
const RETRY_MS = 2_000;

type State = { s: PersonSrpActivities | null; error: string | null };

async function ask(individualId: string): Promise<State> {
  try {
    const res = await fetch('/api/person-srp-activities', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ individualId }),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok ? { s: data.srpActivities ?? null, error: null } : { s: null, error: data.error || "Couldn't check SRP." };
  } catch {
    return { s: null, error: "Couldn't reach the server." };
  }
}

export function SrpActivities({ individualId, inSrp, ownActivityIds }: {
  individualId: string; inSrp: boolean;
  // Activities already listed from our own lists, left out here.
  ownActivityIds: string[];
}) {
  const [state, setState] = useState<State>({ s: null, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!inSrp) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retried = false;
    const run = () => ask(individualId).then(next => {
      if (!live) return;
      // One quiet retry: two first checks at once (two tabs, a double tap) can fail one of them (cluster-notebook,
      // reported 2026-12-06).
      if (next.error && !retried) { retried = true; timer = setTimeout(run, RETRY_MS); return; }
      setState(next);
      if (srpCheckPending(next.s)) timer = setTimeout(run, POLL_MS);
    });
    void run();
    return () => { live = false; clearTimeout(timer); };
  }, [individualId, inSrp, attempt]);

  const muted = { fontSize: 12, color: '#718096' } as const;
  if (!inSrp) return <div style={muted}>Not in SRP yet, so SRP has no activities for them.</div>;
  if (state.error) {
    return (
      <div role="alert" style={{ fontSize: 12, color: '#9b2c2c', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span>{state.error}</span>
        <button type="button" onClick={() => { setState({ s: null, error: null }); setAttempt(a => a + 1); }}
          style={{ background: 'none', border: 'none', padding: 0, fontSize: 12, color: '#2b6cb0', cursor: 'pointer' }}>Try again</button>
      </div>
    );
  }
  const now = new Date();
  const s = state.s;
  const entries = s?.status === 'DONE' ? srpActivityEntries(s.entries, new Set(ownActivityIds), now) : [];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={muted} aria-live="polite">{srpStatusText(s, now)}</div>
      {s?.status === 'DONE' && entries.length === 0 && <div style={muted}>{srpEmptyText(s.entries.length)}</div>}
      {entries.map(e => (
        <div key={e.key} style={{ fontSize: 12, color: '#2d3748' }}>
          {e.lines.map((l, i) => <div key={i}>{l}</div>)}
          {e.note && <div style={{ color: '#744210' }}>{e.note}</div>}
        </div>
      ))}
    </div>
  );
}

// The "Check SRP" button, for Administrators only; nothing is asked until it is pressed. Nothing for someone not in
// SRP. Key it by person so another person starts unpressed.
export function SrpCheck({ individualId, inSrp, ownActivityIds }: { individualId: string; inSrp: boolean; ownActivityIds: string[] }) {
  const [checking, setChecking] = useState(false);
  if (!inSrp) return null;
  if (!checking) {
    return (
      <button type="button" onClick={() => setChecking(true)}
        style={{ alignSelf: 'flex-start', background: 'white', border: '1px solid #bee3f8', borderRadius: 6, padding: '4px 10px', minHeight: 32, fontSize: 12, color: '#3182ce', cursor: 'pointer' }}>
        Check SRP for other activities
      </button>
    );
  }
  return (
    <div style={{ borderTop: '1px solid #edf2f7', paddingTop: 4 }}>
      <div style={{ fontSize: 12, color: '#4a5568' }}>In SRP</div>
      <SrpActivities individualId={individualId} inSrp={inSrp} ownActivityIds={ownActivityIds} />
    </div>
  );
}
