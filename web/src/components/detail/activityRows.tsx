import type { Activity } from '@/types';
import type { ActivityCounts, ActivityTotals } from '@/lib/clusterNotebook';
import { countText, sumCounts } from '@/lib/activityTotals';
import { isValidInt, type ActivityNumericField } from './shared';

export function actTotal(acts: (Activity | undefined)[]) {
  return acts.reduce((acc, a) => ({
    act:  acc.act  + parseInt((a?.act  || '0'), 10),
    part: acc.part + parseInt((a?.part || '0'), 10),
    fof:  acc.fof  + parseInt((a?.fof  || '0'), 10),
  }), { act: 0, part: 0, fof: 0 });
}

// Highlighting is driven entirely by cluster-notebook's ActivitySummary.isOverridden
// now (2026-09-14) -- one flag for the whole {act, part, fof} triple, not a per-field
// diff against a separately-fetched SRP value. So the row is either fully amber or not.
// highlightOverrides defaults on, but is turned off for Devotional Gatherings
// specifically (2026-10-05): cluster-notebook now has a write-back path that will
// (eventually) push an overridden DG value to SRP itself, so a manual DG override no
// longer represents a standing discrepancy worth flagging -- it's not a divergence
// waiting to be reconciled, just a value on its way there. The other three activity
// types have no such write-back yet, so they keep the amber cue.
export function ActRow({ label, userVals, onChange, onBlur, readonly, highlightOverrides = true }: {
  label: string;
  userVals: Activity;
  onChange: (field: ActivityNumericField, v: string) => void;
  onBlur: (field: ActivityNumericField) => void;
  readonly?: boolean;
  highlightOverrides?: boolean;
}) {
  const highlighted = highlightOverrides && !!userVals.isOverridden;

  function cls(val: string) {
    return [readonly ? 'ro' : '', highlighted ? 'overridden' : '', !readonly && !isValidInt(val) ? 'error' : ''].filter(Boolean).join(' ') || undefined;
  }

  function field(key: ActivityNumericField) {
    return (
      <input
        type="text" value={userVals[key] || ''} className={cls(String(userVals[key]))} readOnly={readonly}
        onChange={e => onChange(key, e.target.value)}
        onBlur={() => onBlur(key)}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
    );
  }

  return (
    <tr>
      <td className="row-label" style={{ textAlign: 'right', paddingLeft: 4, paddingRight: 10 }}>{label}</td>
      <td>{field('act')}</td>
      <td>{field('part')}</td>
      <td>{field('fof')}</td>
    </tr>
  );
}

// The activities card's group view: cluster-notebook's sums over this nucleus and every nucleus under it, read-only.
// Blank means no nucleus in the group has that figure recorded.
export function GroupActivitiesTable({ totals }: { totals: ActivityTotals }) {
  const under = totals.nucleiCounted - 1;
  const educational = [totals.childrensClasses, totals.juniorYouthGroups, totals.studyCircles];
  const row = (label: string, c: ActivityCounts, total = false) => (
    <tr className={total ? 'total-row' : undefined}>
      <td className="row-label" style={total ? undefined : { textAlign: 'right', paddingLeft: 4, paddingRight: 10 }}>{label}</td>
      <td><input className="plain" type="text" value={countText(c.number)} readOnly /></td>
      <td><input className="plain" type="text" value={countText(c.participants)} readOnly /></td>
      <td><input className="plain" type="text" value={countText(c.participantsFof)} readOnly /></td>
    </tr>
  );
  return <>
    <div className="sync-note">
      Totals for this nucleus and the {under} {under === 1 ? 'nucleus' : 'nuclei'} under it. Read-only.
    </div>
    <div className="act-table-wrap">
      <table className="act-table">
        <thead>
          <tr>
            <th className="left">Activity</th>
            <th>Number</th><th>Participants</th><th>Friends of the Faith</th>
          </tr>
        </thead>
        <tbody>
          {row("Children's Classes", totals.childrensClasses)}
          {row('Junior Youth Groups', totals.juniorYouthGroups)}
          {row('Study Circles', totals.studyCircles)}
          {row('Total Educational Activities', sumCounts(educational), true)}
          {row('Devotional Gatherings', totals.devotionalGathering)}
          {row('Total Activities', sumCounts([...educational, totals.devotionalGathering]), true)}
        </tbody>
      </table>
    </div>
  </>;
}

export function TotalRow({ label, totals }: { label: string; totals: { act: number; part: number; fof: number } }) {
  return (
    <tr className="total-row">
      <td className="row-label">{label}</td>
      <td><input className="plain" type="text" value={totals.act} readOnly /></td>
      <td><input className="plain" type="text" value={totals.part} readOnly /></td>
      <td><input className="plain" type="text" value={totals.fof} readOnly /></td>
    </tr>
  );
}
