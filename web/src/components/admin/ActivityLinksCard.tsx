'use client';

import { useRef, useState } from 'react';
import type { Activity, AdminPlace } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { groupUnlinked, nucleusChoices } from '@/lib/activityLinks';
import { activityTypeFromParam, summaryLine } from '@/lib/activityView';
import { changeBanner } from '@/lib/activityEdit';
import CollapsibleCard from '../CollapsibleCard';
import { INPUT, ROW_BTN, TAG } from './styles';

const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };

// Activities SRP places on no nucleus, in one cluster (#257): by locality, running first, finished folded. An admin
// links one to a nucleus: a neighbourhood SRP has is set in SRP (queued, #259); any other nucleus (an Area, Network,
// Population, or a neighbourhood not in SRP) is kept here, and wins over SRP's placement on every later read. A link made
// here can be undone, which puts it back at its locality. Starts collapsed and reads on each open, like the other review cards. Keyed by cluster in AdminClient.
export default function ActivityLinksCard({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ activities: Activity[]; places: AdminPlace[] } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [picking, setPicking] = useState<string | null>(null);
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<{ id: string; text: string } | null>(null);
  const [finishedOpen, setFinishedOpen] = useState<Record<string, boolean>>({});

  // Latest read; an older read never overwrites a newer one.
  const readSeq = useRef(0);
  const load = async () => {
    const seq = ++readSeq.current;
    setLoadError('');
    const { data: d, error } = await adminRead(`/api/admin/activities?cluster=${encodeURIComponent(cluster)}`, "Couldn't load the activities");
    if (seq !== readSeq.current) return;
    if (error) { setLoadError(error); return; }
    setData({ activities: d.activities, places: d.places });
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void load();
  };

  async function act(activityId: string, method: 'POST' | 'DELETE', nucleusId?: string) {
    setBusy(true);
    setActionError(null);
    const { error } = await adminWrite('/api/admin/activities', method, { cluster, activityId, nucleusId },
      method === 'POST' ? "Couldn't link the activity" : "Couldn't undo the link");
    setBusy(false);
    if (error) { setActionError({ id: activityId, text: error }); return; }
    setPicking(null);
    setChoice('');
    void load();
  }

  const row = (a: Activity) => {
    const kind = activityTypeFromParam(a.activityType);
    const choices = picking === a.id && data ? nucleusChoices(data.places, a.localityName) : [];
    return (
      <div key={a.id} style={{ padding: '8px 0', borderTop: '1px solid #edf2f7', fontSize: 14 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
          <span>{summaryLine(a)}</span>
          {kind && <span style={TAG}>{kind.singular}</span>}
        </div>
        {a.linkedHere && a.nucleusId ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
            <span style={MUTED}>Linked to {a.placeName}</span>
            <button type="button" disabled={busy} onClick={() => void act(a.id, 'DELETE')} style={ROW_BTN}>Unlink</button>
            <button type="button" disabled={busy} onClick={() => { setPicking(a.id); setChoice(''); }} style={ROW_BTN}>Change</button>
          </div>
        ) : picking !== a.id && (
          <button type="button" disabled={busy} onClick={() => { setPicking(a.id); setChoice(''); }} style={{ ...ROW_BTN, marginTop: 4 }}>Link to nucleus</button>
        )}
        {picking === a.id && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
            <select value={choice} onChange={e => setChoice(e.target.value)} aria-label={`Nucleus for ${a.title}`} style={{ ...INPUT, width: 'auto', flex: 1, minWidth: 180 }}>
              <option value="">Choose a nucleus…</option>
              {choices.map(c => {
                const name = c.locality ? `${c.name} (${c.locality})` : c.name;
                return <option key={c.id} value={c.id}>{c.inSrp ? `${name} · updates SRP` : name}</option>;
              })}
            </select>
            <button type="button" disabled={busy || !choice} onClick={() => void act(a.id, 'POST', choice)} style={ROW_BTN}>Link</button>
            <button type="button" disabled={busy} onClick={() => setPicking(null)} style={ROW_BTN}>Cancel</button>
          </div>
        )}
        {a.pendingChanges.map(c => {
          const b = changeBanner(c);
          return b && <div key={c.id} style={{ fontSize: 12, marginTop: 4, color: b.tone === 'error' ? '#c53030' : '#2a4365' }}>{b.text}</div>;
        })}
        {actionError?.id === a.id && <div role="alert" style={{ color: '#c53030', fontSize: 13, marginTop: 4 }}>{actionError.text}</div>}
      </div>
    );
  };

  const groups = data ? groupUnlinked(data.activities) : [];
  return (
    <CollapsibleCard title={data ? `Activities not linked to a nucleus (${data.activities.filter(a => !a.linkedHere).length})` : 'Activities not linked to a nucleus'} open={open} onToggle={toggle}>
      {loadError && (
        <div style={{ color: '#c53030', fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>{loadError}</span>
          {!data && <button type="button" onClick={() => void load()} style={ROW_BTN}>Try again</button>}
        </div>
      )}
      {!data && !loadError && <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>}
      {data && groups.length === 0 && <div style={MUTED}>Every activity here is placed on a nucleus.</div>}
      {groups.map(g => {
        const key = g.locality ?? '';
        const showFinished = !!finishedOpen[key];
        return (
          <div key={key} style={{ marginTop: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#2d3748' }}>{g.locality ?? 'No locality'}</div>
            {g.running.map(row)}
            {g.finished.length > 0 && (
              <>
                <button type="button" aria-expanded={showFinished} onClick={() => setFinishedOpen(o => ({ ...o, [key]: !showFinished }))}
                  style={{ ...ROW_BTN, border: 'none', background: 'none', padding: 0, color: '#4a5568' }}>
                  {showFinished ? '▾' : '▸'} Finished ({g.finished.length})
                </button>
                {showFinished && g.finished.map(row)}
              </>
            )}
          </div>
        );
      })}
    </CollapsibleCard>
  );
}
