'use client';

import { useEffect, useState } from 'react';
import type { Activity } from '@/lib/clusterNotebook';
import { activityTypeFromParam, groupByNucleus, summaryLine } from '@/lib/activityView';
import { readJsonLenient } from '@/lib/apiClient';

interface Props {
  nucleus: string;
  // cluster-notebook's activity type: cc, jyg or sc.
  code: string;
  // The page's "Including" switch: the group's activities, grouped by neighbourhood.
  includeChildren: boolean;
  onBack: () => void;
  onOpen: (activityId: string) => void;
}

const BTN: React.CSSProperties = { minHeight: 44, padding: '4px 14px', borderRadius: 6, fontSize: 13, cursor: 'pointer', border: '1px solid #cbd5e0', background: 'white', color: '#2a4365' };
const ROW: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, width: '100%', minHeight: 44, padding: '8px 0',
  border: 'none', borderBottom: '1px solid #edf2f7', background: 'none', font: 'inherit', fontSize: 14, color: '#2d3748', textAlign: 'left', cursor: 'pointer',
};
const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };

type Data = { nuclei: { id: string; name: string }[]; activities: Activity[] };

// A nucleus's children's classes, junior youth groups or study circles (#257, read only): running first, one line
// each, completed ones folded. On a parent or Area in "Including", one card per neighbourhood.
export default function ActivityListView({ nucleus, code, includeChildren, onBack, onOpen }: Props) {
  const kind = activityTypeFromParam(code);
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState('');
  const [openCompleted, setOpenCompleted] = useState<Record<string, boolean>>({});

  const url = `/api/activities?nucleus=${encodeURIComponent(nucleus)}&type=${encodeURIComponent(code)}${includeChildren ? '&includeChildren=1' : ''}`;
  function load() {
    return fetch(url).then(r => readJsonLenient(r, 'Could not load the activities.'))
      .then((d: Data) => { setData(d); setLoadError(''); }, (e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)));
  }
  useEffect(() => { void load(); }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = kind?.plural ?? 'Activities';
  const header = (
    <div className="page-header">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 0 }}>
        <button className="back-btn" onClick={onBack} style={{ minHeight: 44 }}>← Back</button>
        <div style={{ minWidth: 0 }}>
          <h1>{title}</h1>
          <div className="meta">{nucleus}</div>
        </div>
      </div>
    </div>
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

  const groups = groupByNucleus(data.activities, data.nuclei);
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
        {groups.length === 0 && (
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
