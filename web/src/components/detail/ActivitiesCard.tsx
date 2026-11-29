import type { ActivityTotals } from '@/lib/clusterNotebook';
import { ActRow, GroupActivitiesTable, TotalRow } from './activityRows';
import type { actTotal } from '@/lib/activityTotals';
import type { ActivityNumericField, FormState, SetOpen } from './shared';

// Activities
export default function ActivitiesCard({ activitiesOpen, setActivitiesOpen, groupOption, showGroup, setActivitiesGroup, totals, form, canWrite, setAct, commitActField, edTotal, allTotal }: {
  activitiesOpen: boolean;
  setActivitiesOpen: SetOpen;
  groupOption: string | null;
  showGroup: boolean;
  setActivitiesGroup: SetOpen;
  totals: ActivityTotals | null;
  form: FormState;
  canWrite: boolean;
  setAct: (actKey: keyof FormState['activities'], field: ActivityNumericField, val: string) => void;
  commitActField: (actKey: keyof FormState['activities'], field: ActivityNumericField, rowLabel: string) => void;
  edTotal: ReturnType<typeof actTotal>;
  allTotal: ReturnType<typeof actTotal>;
}) {
  return (
    <div className="card">
      <div
        className="card-header"
        onClick={() => setActivitiesOpen(o => !o)}
        style={{ cursor: 'pointer', userSelect: 'none' }}
      >
        <span><span style={{ fontSize: 11, marginRight: 6 }}>{activitiesOpen ? '▼' : '▶'}</span>Educational Activities &amp; Devotionals</span>
      </div>
      {activitiesOpen && <div className="card-body">
        {groupOption && (
          // A sliding switch, not two buttons (owner, 2026-11-27): off is this nucleus, on is the group.
          <div className="switch-row">
            <span className={showGroup ? undefined : 'on'} onClick={() => setActivitiesGroup(false)}>This nucleus</span>
            <button type="button" role="switch" aria-checked={showGroup} aria-label={groupOption}
              className={`switch${showGroup ? ' checked' : ''}`} onClick={() => setActivitiesGroup(g => !g)}>
              <span className="knob" />
            </button>
            <span className={showGroup ? 'on' : undefined} onClick={() => setActivitiesGroup(true)}>{groupOption}</span>
          </div>
        )}
        {showGroup && totals ? (
          <GroupActivitiesTable totals={totals} />
        ) : <>
        <div className="sync-note">
          Numbers come from cluster-notebook. Amber rows are manually overridden.
        </div>
        {/* A group total typed into a parent's own cells would be counted twice (cluster-notebook, 2026-11-27). */}
        {groupOption && (
          <div className="sync-note">
            These are this nucleus&apos;s own numbers. Don&apos;t enter the group&apos;s totals here — they&apos;re under “{groupOption}”.
          </div>
        )}
        <div className="act-table-wrap">
          <table className="act-table">
            <thead>
              <tr>
                <th className="left">Activity</th>
                <th>Number</th><th>Participants</th><th>Friends of the Faith</th>
              </tr>
            </thead>
            <tbody>
              <ActRow label="Children's Classes" userVals={form.activities.ccs} readonly={!canWrite}
                onChange={(f, v) => setAct('ccs', f, v)} onBlur={f => commitActField('ccs', f, "Children's Classes")} />
              <ActRow label="Junior Youth Groups" userVals={form.activities.jygs} readonly={!canWrite}
                onChange={(f, v) => setAct('jygs', f, v)} onBlur={f => commitActField('jygs', f, 'Junior Youth Groups')} />
              <ActRow label="Study Circles" userVals={form.activities.scs} readonly={!canWrite}
                onChange={(f, v) => setAct('scs', f, v)} onBlur={f => commitActField('scs', f, 'Study Circles')} />
              <TotalRow label="Total Educational Activities" totals={edTotal} />
              <ActRow label="Devotional Gatherings" userVals={form.activities.devotionals} readonly={!canWrite} highlightOverrides={false}
                onChange={(f, v) => setAct('devotionals', f, v)} onBlur={f => commitActField('devotionals', f, 'Devotional Gatherings')} />
              <TotalRow label="Total Activities" totals={allTotal} />
            </tbody>
          </table>
        </div>
        </>}
      </div>}
    </div>
  );
}
