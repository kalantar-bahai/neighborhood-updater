'use client';

import { useEffect, useState } from 'react';
import type { Activity, ActivityStudyItem, Roster } from '@/lib/clusterNotebook';
import { activityTypeFromParam, dateRange, itemLabel, othersLines, participantsHeading, personName, studyingText } from '@/lib/activityView';
import { formatDate } from '@/lib/people';
import { readJsonLenient } from '@/lib/apiClient';

interface Props {
  nucleus: string;
  code: string;
  activityId: string;
  onBack: () => void;
}

const BTN: React.CSSProperties = { minHeight: 44, padding: '4px 14px', borderRadius: 6, fontSize: 13, cursor: 'pointer', border: '1px solid #cbd5e0', background: 'white', color: '#2a4365' };
const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };
const LABEL: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: '#4a5568', textTransform: 'uppercase', letterSpacing: 0.3, margin: '12px 0 4px' };
const CHIP: React.CSSProperties = { display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 12, background: '#ebf8ff', color: '#2a4365', border: '1px solid #bee3f8' };

// Named people, one per line (✓ for completed when `marks`), then who else there is.
function People({ roster, marks = false }: { roster: Roster; marks?: boolean }) {
  const others = othersLines(roster);
  if (roster.people.length === 0 && others.length === 0) return <div style={MUTED}>No one recorded.</div>;
  return (
    <div style={{ fontSize: 14, color: '#2d3748', lineHeight: 1.6 }}>
      {roster.people.map((p, i) => (
        <div key={p.individualId ?? `srp-${i}`}>{personName(p) || 'Someone'}{marks && p.completed ? ' ✓' : ''}</div>
      ))}
      {others.map(line => <div key={line} style={MUTED}>{line}</div>)}
    </div>
  );
}

function CompletedItem({ item }: { item: ActivityStudyItem }) {
  const dates = dateRange(item.startDate, item.endDate);
  return (
    <div style={{ padding: '8px 0', borderBottom: '1px solid #edf2f7' }}>
      <div style={{ fontSize: 14, fontWeight: 600, color: '#2d3748' }}>{itemLabel(item) || 'Study item'}</div>
      <div style={MUTED}>{[dates, `${item.completedCount} completed`].filter(Boolean).join(' · ')}</div>
      <div style={LABEL}>Teachers then</div>
      <People roster={item.facilitators} />
      <div style={LABEL}>Participants then</div>
      <People roster={item.participants} marks />
    </div>
  );
}

// One children's class, junior youth group or study circle (#257, read only): who teaches and takes part now, what
// it studies, and (not for study circles, which keep no history) what it completed before.
export default function ActivityView({ nucleus, code, activityId, onBack }: Props) {
  const kind = activityTypeFromParam(code);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  const url = `/api/activities?nucleus=${encodeURIComponent(nucleus)}&type=${encodeURIComponent(code)}&activity=${encodeURIComponent(activityId)}`;
  function load() {
    return fetch(url).then(async r => {
      if (r.status === 404) { setNotFound(true); return; }
      const d = await readJsonLenient(r, 'Could not load this activity.');
      setActivity(d.activity);
      setLoadError('');
    }).catch((e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)));
  }
  useEffect(() => { void load(); }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  const header = (
    <div className="page-header">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 0 }}>
        <button className="back-btn" onClick={onBack} style={{ minHeight: 44 }}>← Back</button>
        <div style={{ minWidth: 0 }}>
          <h1>{activity?.title ?? kind?.singular ?? 'Activity'}</h1>
          <div className="meta">{activity?.placeName ?? nucleus}</div>
        </div>
      </div>
    </div>
  );

  if (notFound || !activity) {
    return (
      <>
        {header}
        <div className="container"><div className="card"><div className="card-body">
          {notFound ? (
            <>
              <div style={{ fontSize: 14, color: '#4a5568', marginBottom: 12 }}>That activity wasn&apos;t found.</div>
              <button onClick={onBack} style={BTN}>Back</button>
            </>
          ) : loadError ? (
            <>
              <div style={{ color: '#e53e3e', fontSize: 13, marginBottom: 8 }}>{loadError}</div>
              <button onClick={() => { setLoadError(''); void load(); }} style={BTN}>Try again</button>
            </>
          ) : <div style={MUTED}>Loading…</div>}
        </div></div></div>
      </>
    );
  }

  const studying = studyingText(activity);
  const started = activity.startDate ? `started ${formatDate(activity.startDate)}` : '';
  const ended = activity.completed && activity.endDate ? `ended ${formatDate(activity.endDate)}` : '';
  const history = activity.activityType === 'sc' ? [] : activity.completedStudyItems;

  return (
    <>
      {header}
      <div className="container">
        <div className="card"><div className="card-body">
          <div style={MUTED}>{[kind?.singular, started, ended].filter(Boolean).join(' · ')}</div>
          {studying && <div style={{ fontSize: 15, color: '#2d3748', marginTop: 8 }}>{studying}</div>}
          {(activity.commentTags.length > 0 || activity.commentText) && (
            <div style={{ marginTop: 10 }}>
              {activity.commentTags.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: activity.commentText ? 6 : 0 }}>
                  {activity.commentTags.map(t => <span key={t} style={CHIP}>{t}</span>)}
                </div>
              )}
              {activity.commentText && <div style={{ fontSize: 14, color: '#4a5568' }}>{activity.commentText}</div>}
            </div>
          )}
        </div></div>

        <div className="card">
          <div className="card-header"><span>Teachers</span></div>
          <div className="card-body"><People roster={activity.facilitators} /></div>
        </div>

        <div className="card">
          <div className="card-header"><span>{participantsHeading(activity)}</span></div>
          <div className="card-body"><People roster={activity.participants} /></div>
        </div>

        {history.length > 0 && (
          <div className="card">
            <button type="button" className="card-header" aria-expanded={historyOpen} onClick={() => setHistoryOpen(o => !o)}
              style={{ width: '100%', border: 'none', font: 'inherit', textAlign: 'left', cursor: 'pointer', minHeight: 44 }}>
              <span>{historyOpen ? '▾' : '▸'} Completed ({history.length})</span>
            </button>
            {historyOpen && <div className="card-body">{history.map((item, i) => <CompletedItem key={i} item={item} />)}</div>}
          </div>
        )}
      </div>
    </>
  );
}
