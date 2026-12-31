import { useState } from 'react';
import { personActivitiesAsOf } from '@/lib/rostersRead';
import { FullListDialog } from './FullListDialog';
import { HistoryStatus, historyLines, usePersonCheck } from '@kalantar-bahai/activity-ui';
import { CheckDetail } from './CheckDetail';
import { NO_ACTIVITIES_TEXT, activitySummary, bookTypeCode, courseGroups, participationRecord, type ChipState, type PersonRow } from '@/lib/people';
import { useStudyCatalog } from './useStudyCatalog';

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

// The one Activities section, on the People card and in the person popup (#367, owner: "SAME code"). It owns its state,
// so it is closed whenever a person is opened in either place; callers key it by the person.
export function ActivitiesSection({ individualId, name, inSrp, participation }: {
  individualId: string; name: string; inSrp: boolean;
  participation: PersonRow['participation'];
}) {
  const [activitiesOpen, setActivitiesOpen] = useState(false);
  const [courseOpen, setCourseOpen] = useState<string | null>(null);
  const [fullList, setFullList] = useState(false);
  // A person's check (#33, owner's Q287): asked once, the first time the section opens; its finds join the Full list.
  const check = usePersonCheck(individualId, inSrp, activitiesOpen);
  const listed = historyLines(participation.map(participationRecord), check.state, new Date()).length;
  const summary = activitySummary(participation);
  // SRP's Books and Courses records join the chips once the check has read them (#688, Q316); the catalog gives a
  // record with no activity its short code.
  const books = check.state.s?.status === 'DONE' ? check.state.s.books : [];
  const catalog = useStudyCatalog(books.map(bookTypeCode));
  const groups = courseGroups(participation, books, catalog);
  const open = groups.flatMap(g => g.chips.map(c => ({ ...c, id: `${g.type}:${c.key}` }))).find(c => c.id === courseOpen);
  return (
    <div className="pd-section">
      {/* One line, the whole of it the twisty (owner, 2026-12-12): "▶ ACTIVITIES (2 current · 2 past)". Always openable:
          opening it also asks SRP for activities beyond the lists we read (#323). */}
      <button type="button" className="pd-section-label" onClick={() => setActivitiesOpen(o => !o)} aria-expanded={activitiesOpen}
        style={{ display: 'flex', gap: 6, alignItems: 'center', background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', minHeight: 32 }}>
        <span aria-hidden>{activitiesOpen ? '▼' : '▶'}</span>Activities
        {/* The label style capitalises; the summary keeps its own case: "ACTIVITIES (2 current · 2 past)". */}
        <span style={{ textTransform: 'none', fontWeight: 400, letterSpacing: 0 }}>{`(${summary})`}</span>
      </button>
      {/* Inside: how old each locality's lists are (#321), as a stale list otherwise looks current; or that there are none. */}
      {activitiesOpen && participation.length === 0 && <div style={{ fontSize: 13, color: '#718096' }}>{NO_ACTIVITIES_TEXT}</div>}
      {activitiesOpen && participation.length > 0 && personActivitiesAsOf(participation, new Date()).map(line => (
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
      {activitiesOpen && listed > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, fontSize: 11, color: '#718096' }}>
          <span>green: facilitating now · ◐ taking part now · grey: not completed · 🎓 facilitated</span>
          <button type="button" onClick={() => setFullList(true)}
            style={{ background: 'none', border: 'none', padding: 0, fontSize: 12, color: '#2b6cb0', cursor: 'pointer', whiteSpace: 'nowrap' }}>
            Full list
          </button>
        </div>
      )}
      {activitiesOpen && <HistoryStatus check={check} />}
      {activitiesOpen && <CheckDetail check={check} />}
      {fullList && <FullListDialog name={name} participation={participation} check={check} close={() => setFullList(false)} />}
    </div>
  );
}
