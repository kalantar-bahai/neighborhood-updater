import { personActivitiesAsOf } from '@/lib/rostersRead';
import { SrpActivities } from './SrpActivities';
import { activitySummary, courseGroups, type ChipState, type PersonRow } from '@/lib/people';

// Activities come with the list, so they show at once. One summary line; a click opens the course chips
// (layout A), and "Full list" under them opens every activity in a dialog (owner, 2026-11-23).
// Chips (owner, 2026-11-23): one row per activity type. Green: facilitating now; blue ◐: taking part now;
// white: completed or facilitated; grey: took part, not completed (struck through when SRP says never
// completed). 🎓 marks anything they facilitated. Tap a chip for its entries (see courseGroups).
const CHIP_STYLE: Record<ChipState, { background: string; color: string; border: string; mark: string; strike?: boolean }> = {
  facilitating: { background: '#c6f6d5', color: '#22543d', border: '#9ae6b4', mark: '' },
  current: { background: '#bee3f8', color: '#2a4365', border: '#90cdf4', mark: ' ◐' },
  done: { background: 'white', color: '#2d3748', border: '#cbd5e0', mark: '' },
  ended: { background: '#edf2f7', color: '#718096', border: '#e2e8f0', mark: '' },
  notCompleted: { background: '#edf2f7', color: '#718096', border: '#e2e8f0', mark: '', strike: true },
};

export function ActivitiesSection({ individualId, inSrp, participation, activitiesOpen, setActivitiesOpen, courseOpen, setCourseOpen, openFullList }: {
  individualId: string; inSrp: boolean;
  participation: PersonRow['participation'];
  activitiesOpen: boolean; setActivitiesOpen: (update: (open: boolean) => boolean) => void;
  courseOpen: string | null; setCourseOpen: (update: (id: string | null) => string | null) => void;
  openFullList: () => void;
}) {
  const summary = activitySummary(participation);
  const groups = courseGroups(participation);
  const open = groups.flatMap(g => g.chips.map(c => ({ ...c, id: `${g.type}:${c.key}` }))).find(c => c.id === courseOpen);
  return (
    <div className="pd-section">
      <div className="pd-section-label">Activities</div>
      {/* Always openable: opening it also asks SRP for activities beyond the lists we read (#323). */}
      <button type="button" onClick={() => setActivitiesOpen(o => !o)} aria-expanded={activitiesOpen}
        style={{ display: 'flex', gap: 6, alignItems: 'center', background: 'none', border: 'none', padding: 0, fontSize: 13, color: '#2d3748', cursor: 'pointer', textAlign: 'left' }}>
        <span style={{ fontSize: 11, color: '#718096' }}>{activitiesOpen ? '▼' : '▶'}</span>{summary}
      </button>
      {/* How old each locality's lists are (#321): a stale list otherwise looks current. */}
      {participation.length > 0 && personActivitiesAsOf(participation, new Date()).map(line => (
        <div key={line} style={{ fontSize: 11, color: '#718096' }}>{line}</div>
      ))}
      {activitiesOpen && groups.map(g => (
        <div key={g.type}>
          <div style={{ fontSize: 12, color: '#4a5568' }}>{g.label}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
            {g.chips.map(c => {
              const id = `${g.type}:${c.key}`;
              const st = CHIP_STYLE[c.state];
              return (
                <button key={id} type="button" aria-pressed={courseOpen === id} title={c.title ?? c.label}
                  onClick={() => setCourseOpen(o => (o === id ? null : id))}
                  style={{ fontSize: 12, padding: '2px 8px', borderRadius: 10, cursor: 'pointer', background: st.background, color: st.color, textDecoration: st.strike ? 'line-through' : undefined,
                    border: `1px solid ${courseOpen === id ? '#2b6cb0' : st.border}` }}>
                  {c.label}{st.mark}{c.facilitated && ' 🎓'}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {activitiesOpen && open && (
        <div style={{ fontSize: 12, color: '#4a5568' }}>
          <div style={{ fontWeight: 600 }}>{open.title ?? open.label}</div>
          {open.lines.map((l, k) => <div key={k}>{l}</div>)}
        </div>
      )}
      {activitiesOpen && participation.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, fontSize: 11, color: '#718096' }}>
          <span>green: facilitating now · ◐ taking part now · grey: not completed · 🎓 facilitated</span>
          <button type="button" onClick={openFullList}
            style={{ background: 'none', border: 'none', padding: 0, fontSize: 12, color: '#2b6cb0', cursor: 'pointer', whiteSpace: 'nowrap' }}>
            Full list
          </button>
        </div>
      )}
      {activitiesOpen && (
        <div style={{ borderTop: '1px solid #edf2f7', paddingTop: 4 }}>
          <div style={{ fontSize: 12, color: '#4a5568' }}>Also in SRP</div>
          <SrpActivities key={individualId} individualId={individualId} inSrp={inSrp} ownActivityIds={participation.map(p => p.activityId)} />
        </div>
      )}
    </div>
  );
}
