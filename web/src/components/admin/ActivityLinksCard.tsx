'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Activity, AdminPlace } from '@/lib/clusterNotebook';
import { adminRead, adminWrite } from '@/lib/apiClient';
import { adminActivityFromSearch, adminActivityHref, groupUnlinked, nucleusChoices, splitLinkedHere } from '@/lib/activityLinks';
import { searchByName } from '@/lib/nucleusSearch';
import { activityTypeFromParam, summaryLine } from '@/lib/activityView';
import { changeBanner } from '@/lib/activityEdit';
import CollapsibleCard from '../CollapsibleCard';
import { ActivityCards } from '../ActivityView';
import { BLUE, INPUT, ROW_BTN, TAG } from './styles';

const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };

// Activities SRP places on no nucleus, in one cluster (#257): by locality, running first, finished folded. An admin
// links one to a nucleus: a neighbourhood SRP has is set in SRP (queued, #259); any other nucleus (an Area, Network,
// Population, or a neighbourhood not in SRP) is kept here, and wins over SRP's placement on every later read. A link made
// here can be undone, which puts it back at its locality. Starts collapsed and reads on each open, like the other review cards. Keyed by cluster in AdminClient.
// The activity this card's address names, if any (#267); this card only answers for its own cluster.
function activityInAddress(cluster: string): string | null {
  if (typeof window === 'undefined') return null;
  const at = adminActivityFromSearch(window.location.search);
  return at && at.cluster === cluster ? at.activityId : null;
}

export default function ActivityLinksCard({ cluster }: { cluster: string }) {
  // Opened at an activity's address: open, and read, at once.
  const [open, setOpen] = useState(() => activityInAddress(cluster) !== null);
  const [data, setData] = useState<{ activities: Activity[]; places: AdminPlace[] } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [picking, setPicking] = useState<string | null>(null);
  const [choice, setChoice] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<{ id: string; text: string } | null>(null);
  const [finishedOpen, setFinishedOpen] = useState<Record<string, boolean>>({});
  const [viewing, setViewing] = useState<string | null>(() => activityInAddress(cluster));
  const [linkedOpen, setLinkedOpen] = useState(false);
  // Whether this page pushed the activity's address, so ← Back can step back instead of adding an entry.
  const pushed = useRef(false);

  // Latest read; an older read never overwrites a newer one.
  const readSeq = useRef(0);
  const load = async () => {
    const seq = ++readSeq.current;
    // State changes only once the answer is in, so a read can start from an effect.
    const { data: d, error } = await adminRead(`/api/admin/activities?cluster=${encodeURIComponent(cluster)}`, "Couldn't load the activities");
    if (seq !== readSeq.current) return;
    setLoadError(error);
    if (!error) setData({ activities: d.activities, places: d.places });
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void load();
  };

  // Opened at an activity's address: read the list now, as a first open would.
  // (From a promise callback: load changes state only once its answer is in.)
  useEffect(() => { if (open) void Promise.resolve().then(load); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Browser Back and Forward between the card and an activity.
  useEffect(() => {
    const onPop = () => { pushed.current = false; setViewing(activityInAddress(cluster)); setPicking(null); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [cluster]);

  function openActivity(id: string) {
    window.history.pushState(null, '', adminActivityHref(cluster, id));
    pushed.current = true;
    setViewing(id);
  }

  function closeActivity() {
    setPicking(null);
    if (pushed.current) { window.history.back(); return; }
    window.history.replaceState(null, '', '/admin');
    setViewing(null);
  }

  function startPicking(id: string) {
    setPicking(id);
    setChoice('');
    setQuery('');
  }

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

  // "Linked to …" with Unlink and Change, or "Link to nucleus" and its picker; then the activity's open changes.
  const linkControls = (a: Activity) => {
    const choices = picking === a.id && data ? nucleusChoices(data.places, a.localityName) : [];
    // The home page's matching rule (searchByName), over the cluster's nuclei.
    const found = searchByName(choices, query, c => c.name);
    const chosen = choices.find(c => c.id === choice);
    return (
      <>
        {a.linkedHere && a.nucleusId ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
            <span style={MUTED}>Linked to {a.placeName}</span>
            <button type="button" disabled={busy} onClick={() => void act(a.id, 'DELETE')} style={ROW_BTN}>Unlink</button>
            <button type="button" disabled={busy} onClick={() => startPicking(a.id)} style={ROW_BTN}>Change</button>
          </div>
        ) : picking !== a.id && (
          <button type="button" disabled={busy} onClick={() => startPicking(a.id)} style={{ ...ROW_BTN, marginTop: 4 }}>Link to nucleus</button>
        )}
        {/* Owner 2026-12-03 (#272): search and select, like the home page, then confirm. */}
        {picking === a.id && !chosen && (
          <div style={{ marginTop: 6 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="search" value={query} onChange={e => setQuery(e.target.value)} autoFocus placeholder="Search nuclei…"
                aria-label={`Search nuclei to link ${a.title} to`} style={{ ...INPUT, flex: 1, minWidth: 0 }} />
              <button type="button" onClick={() => setPicking(null)} style={ROW_BTN}>Cancel</button>
            </div>
            {query.trim() && (
              <div style={{ marginTop: 4 }}>
                {found.map(c => (
                  <button key={c.id} type="button" className="picker-item" onClick={() => setChoice(c.id)}
                    style={{ display: 'block', width: '100%', textAlign: 'left', font: 'inherit', minWidth: 0 }}>
                    <div className="name">{c.name}</div>
                    <div className="sub">{[c.locality, c.inSrp ? 'updates SRP' : null].filter(Boolean).join(' · ') || 'No locality'}</div>
                  </button>
                ))}
                <div style={{ ...MUTED, fontSize: 12, padding: '4px 2px' }}>
                  {found.length === 0 ? 'No nucleus matches.' : found.length === 1 ? '1 nucleus' : `${found.length} nuclei`}
                </div>
              </div>
            )}
          </div>
        )}
        {picking === a.id && chosen && (
          <div style={{ marginTop: 6, padding: 10, border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 14 }}>
            <div>Link <strong>{a.title}</strong> to <strong>{chosen.name}</strong>{chosen.locality ? ` (${chosen.locality})` : ''}?</div>
            {chosen.inSrp && <div style={{ ...MUTED, marginTop: 4 }}>This sets its neighbourhood in SRP.</div>}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <button type="button" disabled={busy} onClick={() => void act(a.id, 'POST', chosen.id)} style={{ ...ROW_BTN, ...BLUE }}>Link</button>
              <button type="button" disabled={busy} onClick={() => setChoice('')} style={ROW_BTN}>Choose another</button>
              <button type="button" disabled={busy} onClick={() => setPicking(null)} style={ROW_BTN}>Cancel</button>
            </div>
          </div>
        )}
        {a.pendingChanges.map(c => {
          const b = changeBanner(c);
          return b && <div key={c.id} style={{ fontSize: 12, marginTop: 4, color: b.tone === 'error' ? '#c53030' : '#2a4365' }}>{b.text}</div>;
        })}
        {actionError?.id === a.id && <div role="alert" style={{ color: '#c53030', fontSize: 13, marginTop: 4 }}>{actionError.text}</div>}
      </>
    );
  };

  const row = (a: Activity) => {
    const kind = activityTypeFromParam(a.activityType);
    return (
      <div key={a.id} style={{ padding: '8px 0', borderTop: '1px solid #edf2f7', fontSize: 14 }}>
        {/* Owner 2026-12-03: see the activity before deciding where it belongs (#266). */}
        <button type="button" onClick={() => openActivity(a.id)}
          style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', width: '100%', background: 'none', border: 'none', padding: 0, font: 'inherit', textAlign: 'left', cursor: 'pointer', color: '#2b6cb0', minHeight: 32 }}>
          <span>{summaryLine(a)} ›</span>
          {kind && <span style={TAG}>{kind.singular}</span>}
        </button>
        {linkControls(a)}
      </div>
    );
  };

  // The activity's page, read only apart from linking, over the Admin page (a full page, not a popup); Back returns to
  // this card as it was.
  const shown = viewing && data ? data.activities.find(a => a.id === viewing) : undefined;
  if (shown) {
    return createPortal(
      <div style={{ position: 'fixed', inset: 0, zIndex: 50, overflowY: 'auto', background: '#f7fafc' }}>
        <div className="page-header">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 0 }}>
            <button className="back-btn" onClick={closeActivity} style={{ minHeight: 44 }}>← Back</button>
            <div style={{ minWidth: 0 }}>
              <h1>{shown.title}</h1>
              <div className="meta">{shown.placeName}{shown.localityName && shown.localityName !== shown.placeName ? ` · ${shown.localityName}` : ''}</div>
            </div>
          </div>
        </div>
        <div className="container">
          <div className="card"><div className="card-body">{linkControls(shown)}</div></div>
          <ActivityCards activity={shown} />
        </div>
      </div>,
      document.body,
    );
  }

  // Owner 2026-12-03 (#276): only activities on no nucleus here; those linked here apart, under "Linked here".
  const { unlinked, linkedHere } = splitLinkedHere(data?.activities ?? []);
  const groups = groupUnlinked(unlinked);
  return (
    <CollapsibleCard title={data ? `Activities not linked to a nucleus (${unlinked.length})` : 'Activities not linked to a nucleus'} open={open} onToggle={toggle}>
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
      {linkedHere.length > 0 && (
        <div style={{ marginTop: 14, borderTop: '1px solid #e2e8f0', paddingTop: 8 }}>
          <button type="button" aria-expanded={linkedOpen} onClick={() => setLinkedOpen(o => !o)}
            style={{ ...ROW_BTN, border: 'none', background: 'none', padding: 0, color: '#4a5568', fontWeight: 600 }}>
            {linkedOpen ? '▾' : '▸'} Linked here ({linkedHere.length})
          </button>
          {linkedOpen && linkedHere.map(row)}
        </div>
      )}
    </CollapsibleCard>
  );
}
