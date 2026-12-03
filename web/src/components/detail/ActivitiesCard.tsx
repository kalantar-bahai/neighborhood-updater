import type { ReactNode } from 'react';
import type { ActivityTotals } from '@/lib/clusterNotebook';
import { ActRow, GroupActivitiesTable, TotalRow } from './activityRows';
import type { actTotal } from '@/lib/activityTotals';
import type { ActivityNumericField, FormState, SetOpen } from './shared';
import CollapsibleCard from '../CollapsibleCard';

// Activities. On a parent page in "including" (#189, the page's switch) it shows the group's totals, read only, with
// totalsNote (the caption and the breakdown); a tap on a figure asks onReadOnlyTap to say how to change it.
export default function ActivitiesCard({ activitiesOpen, setActivitiesOpen, groupTotals, including, totalsNote, onReadOnlyTap, childTotal, form, canWrite, setAct, commitActField, edTotal, allTotal, onOpenActivities }: {
  activitiesOpen: boolean;
  setActivitiesOpen: SetOpen;
  groupTotals: ActivityTotals | null;
  // "Including" on the page's switch: the group's totals, or (while they load) only the note, never this nucleus's cells.
  including: boolean;
  totalsNote: ReactNode;
  onReadOnlyTap: () => void;
  // Child neighbourhoods (0 for none): their totals are on the "Including" side of the page's switch.
  childTotal: number;
  form: FormState;
  canWrite: boolean;
  setAct: (actKey: keyof FormState['activities'], field: ActivityNumericField, val: string) => void;
  commitActField: (actKey: keyof FormState['activities'], field: ActivityNumericField, rowLabel: string) => void;
  edTotal: ReturnType<typeof actTotal>;
  allTotal: ReturnType<typeof actTotal>;
  // A row name opens that kind's list of activities (cc, jyg, sc; #257). Devotionals have none yet.
  onOpenActivities: (code: string) => void;
}) {
  return (
    <CollapsibleCard
      title="Educational Activities & Devotionals"
      open={activitiesOpen}
      onToggle={() => setActivitiesOpen(o => !o)}
    >
      {including ? (
        <>
          {/* A tap on the figures (not on the ⓘ or its table) says how to change them. */}
          {groupTotals && <div onClick={onReadOnlyTap}><GroupActivitiesTable totals={groupTotals} onOpen={onOpenActivities} /></div>}
          {totalsNote}
        </>
      ) : <>
      <div className="sync-note">
        Numbers come from cluster-notebook. Amber rows are manually overridden.
      </div>
      {/* A group total typed into a parent's own cells would be counted twice (cluster-notebook, 2026-11-27). */}
      {childTotal > 0 && (
        <div className="sync-note">
          These are this nucleus&apos;s own numbers. Don&apos;t enter the totals of its child neighbourhoods here: they&apos;re shown under “Including” at the top of the page.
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
            <ActRow label="Children's Classes" userVals={form.activities.ccs} readonly={!canWrite} onOpen={() => onOpenActivities('cc')}
              onChange={(f, v) => setAct('ccs', f, v)} onBlur={f => commitActField('ccs', f, "Children's Classes")} />
            <ActRow label="Junior Youth Groups" userVals={form.activities.jygs} readonly={!canWrite} onOpen={() => onOpenActivities('jyg')}
              onChange={(f, v) => setAct('jygs', f, v)} onBlur={f => commitActField('jygs', f, 'Junior Youth Groups')} />
            <ActRow label="Study Circles" userVals={form.activities.scs} readonly={!canWrite} onOpen={() => onOpenActivities('sc')}
              onChange={(f, v) => setAct('scs', f, v)} onBlur={f => commitActField('scs', f, 'Study Circles')} />
            <TotalRow label="Total Educational Activities" totals={edTotal} />
            <ActRow label="Devotional Gatherings" userVals={form.activities.devotionals} readonly={!canWrite} highlightOverrides={false}
              onChange={(f, v) => setAct('devotionals', f, v)} onBlur={f => commitActField('devotionals', f, 'Devotional Gatherings')} />
            <TotalRow label="Total Activities" totals={allTotal} />
          </tbody>
        </table>
      </div>
      </>}
    </CollapsibleCard>
  );
}
