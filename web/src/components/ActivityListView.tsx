'use client';

import { useEffect, useRef, useState } from 'react';
import type { Activity, ActivityChange } from '@/lib/clusterNotebook';
import { activityTypeFromParam, groupByNucleus, summaryLine } from '@/lib/activityView';
import { apiFetch, readJsonLenient } from '@/lib/apiClient';
import { changeBanner } from '@/lib/activityEdit';
import { pendingCreateLine } from '@/lib/activityOptimistic';
import { sendActivityChange } from './activityApi';
import { CreateFlow, type AreaPlaces } from './ActivityFlows';
import { useAreaIncludes } from './useAreaIncludes';
import AppHeader from './AppHeader';
import { PlaceActivities } from './place/lists';
import type { OwnerShown } from '@/lib/participation';
import type { PlaceShow } from '@/lib/nucleusUrl';
import { ownerBody, ownerName, ownerParam } from '@/lib/activityOwner';

interface Props {
  // A nucleus's, or a locality's or cluster's (#538): then `place` says whose activities count (the page's switch) and
  // where a new one may be.
  owner: OwnerShown;
  place?: { side: PlaceShow['side']; localities: { id: string; name: string }[] };
  // cluster-notebook's activity type: cc, jyg or sc.
  code: string;
  // The page's "Including" switch: the group's activities, grouped by neighbourhood.
  includeChildren: boolean;
  // Edit access to the nucleus: Undo and Dismiss on queued creates (#259). A place's comes with its list (canEditActivities).
  canWrite: boolean;
  onBack: () => void;
  onOpen: (activityId: string) => void;
  // An Area's page (#550): a new one goes into a nucleus it includes, else its locality, or a locality chosen.
  area?: Omit<AreaPlaces, 'nuclei'>;
  // Opened by a link with new=1 (#570): the new activity's steps open once the list says this caller may start one.
  // onCreateClosed hears how they ended: the change made, or null when left.
  startCreating?: boolean;
  onCreateClosed?: (change: ActivityChange | null) => void;
}

const BTN: React.CSSProperties = { minHeight: 44, padding: '4px 14px', borderRadius: 6, fontSize: 13, cursor: 'pointer', border: '1px solid #cbd5e0', background: 'white', color: '#2a4365' };
const ROW: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, padding: '8px 0',
  border: 'none', borderBottom: '1px solid #edf2f7', background: 'none', font: 'inherit', fontSize: 14, color: '#2d3748', textAlign: 'left', cursor: 'pointer',
};
const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };

type Data = { nuclei?: { id: string; name: string }[]; activities?: Activity[]; pendingCreates?: ActivityChange[]; createAllowed?: boolean; peopleNotInSrpAllowed?: boolean };

// A nucleus's children's classes, junior youth groups or study circles (#257, read only): running first, one line
// each, completed ones folded. On a parent or Area in "Including", one card per neighbourhood. On a place's page (#538)
// the same screen, its activities a page at a time.
export default function ActivityListView({ owner, place, code, includeChildren, canWrite: nucleusWrite, onBack, onOpen, area, startCreating, onCreateClosed }: Props) {
  const areaIncludes = useAreaIncludes(area && 'nucleus' in owner ? owner.nucleus : null);
  const kind = activityTypeFromParam(code);
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState('');
  const [openCompleted, setOpenCompleted] = useState<Record<string, boolean>>({});
  const [creating, setCreating] = useState(false);
  const [changeError, setChangeError] = useState('');
  const [listChanges, setListChanges] = useState(0);
  const atPlace = 'place' in owner;
  const linkPending = useRef(!!startCreating);
  const created = useRef<ActivityChange | null>(null);

  const url = `/api/activities?${ownerParam(owner)}&type=${encodeURIComponent(code)}${includeChildren && !atPlace ? '&includeChildren=1' : ''}`;
  function load() {
    return apiFetch(url).then(r => readJsonLenient(r, 'Could not load the activities.'))
      .then((d: Data) => {
        setData(d); setLoadError(''); setListChanges(n => n + 1);
        if (linkPending.current) { linkPending.current = false; if (d.createAllowed) setCreating(true); }
      }, (e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)));
  }
  const canWrite = atPlace ? !!data?.createAllowed : nucleusWrite;
  useEffect(() => { void load(); }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new activity waiting for SRP: re-read every 10 seconds, as the activity page does.
  const waiting = !!data?.pendingCreates?.some(c => c.status === 'PENDING' || c.status === 'SENDING');
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => { void load(); }, 10_000);
    return () => clearInterval(timer);
  }, [waiting, url]); // eslint-disable-line react-hooks/exhaustive-deps

  if (creating && kind) {
    return (
      <CreateFlow owner={owner} localities={place?.localities} area={area && { ...area, nuclei: (areaIncludes.data?.includes.nuclei ?? []).map(n => n.name) }} code={kind.code} singular={kind.singular} allowNew={!!data?.peopleNotInSrpAllowed} onClose={() => { const change = created.current; created.current = null; onCreateClosed?.(change); setCreating(false); void load(); }}
        send={async body => { const r = await sendActivityChange(body); if (!r.ok) return r.error; created.current = r.change; return null; }} />
    );
  }

  const title = kind?.plural ?? 'Activities';
  const header = (
    <AppHeader title={title} onBack={onBack}>
      <div className="meta">{ownerName(owner)}</div>
    </AppHeader>
  );

  if (!data) {
    return (
      <>
        {header}
        <div className="container"><div className="card"><div className="card-body">
          {loadError ? (
            <>
              <div style={{ color: '#e53e3e', fontSize: 13, marginBottom: 8 }}>{loadError}</div>
              <button onClick={() => { setLoadError(''); void load(); }} style={BTN}>Try again</button>
            </>
          ) : <div style={MUTED}>Loading…</div>}
        </div></div></div>
      </>
    );
  }

  const groups = atPlace ? [] : groupByNucleus(data.activities ?? [], data.nuclei ?? []);
  // New activities waiting for SRP, drawn from cluster-notebook's records as plain list rows (#270, #274).
  const waitingNew = (data.pendingCreates ?? []).filter(c => c.status === 'PENDING' || c.status === 'SENDING').map(c => ({ id: c.id, line: pendingCreateLine(c) }));
  const row = (a: Activity) => (
    <button key={a.id} type="button" style={ROW} onClick={() => onOpen(a.id)}>
      <span style={{ minWidth: 0 }}>{summaryLine(a)}</span>
      <span aria-hidden style={{ color: '#a0aec0', flexShrink: 0 }}>›</span>
    </button>
  );

  return (
    <>
      {header}
      <div className="container">
        {(data.pendingCreates ?? []).map(c => {
          const b = changeBanner(c);
          if (!b) return null;
          return (
            <div key={c.id} role="status" style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 8, fontSize: 13,
              background: '#fff5f5', border: '1px solid #feb2b2', color: '#9b2c2c',
            }}>
              <span>{b.text}</span>
              {canWrite && (
                <button type="button" style={BTN} onClick={async () => {
                  const r = await sendActivityChange({ ...ownerBody(owner), action: 'dismiss', changeId: c.id });
                  setChangeError(r.ok ? '' : r.error);
                  void load();
                }}>Dismiss</button>
              )}
            </div>
          );
        })}
        {changeError && <div role="alert" style={{ color: '#c53030', fontSize: 13 }}>{changeError}</div>}
        {/* Only when cluster-notebook says this caller may start one here (activityCreateAllowed, #234). */}
        {data.createAllowed && kind && (
          <button type="button" onClick={() => setCreating(true)}
            style={{ ...BTN, minHeight: 48, fontSize: 15, fontWeight: 600, background: '#2b6cb0', color: 'white', border: 'none' }}>
            + New {kind.singular.toLowerCase()}
          </button>
        )}
        {/* New ones waiting for SRP, as plain rows (not tappable until SRP has them). */}
        {waitingNew.length > 0 && (
          <div className="card"><div className="card-body">
            {waitingNew.map(n => <div key={n.id} style={{ ...ROW, cursor: 'default' }}>{n.line}</div>)}
          </div></div>
        )}
        {atPlace && kind && (
          <div className="card"><div className="card-body">
            <PlaceActivities placeId={owner.place} side={place?.side ?? 'EVERYONE'} type={kind.code} refreshKey={listChanges} onOpen={onOpen} />
          </div></div>
        )}
        {!atPlace && groups.length === 0 && waitingNew.length === 0 && (
          <div className="card"><div className="card-body"><div style={MUTED}>None recorded here.</div></div></div>
        )}
        {groups.map(g => {
          const open = !!openCompleted[g.nucleusId];
          return (
            <div className="card" key={g.nucleusId}>
              {/* A heading per neighbourhood only when there is more than one. */}
              {groups.length > 1 && <div className="card-header"><span>{g.name}</span></div>}
              <div className="card-body">
                {g.running.length === 0 && <div style={MUTED}>None running.</div>}
                {g.running.map(row)}
                {g.completed.length > 0 && (
                  <>
                    <button type="button" aria-expanded={open} onClick={() => setOpenCompleted(o => ({ ...o, [g.nucleusId]: !open }))}
                      style={{ ...ROW, borderBottom: open ? ROW.borderBottom : 'none', color: '#4a5568', justifyContent: 'flex-start' }}>
                      {open ? '▾' : '▸'} Completed ({g.completed.length})
                    </button>
                    {open && g.completed.map(row)}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
