import type { Activity } from '@/types';
import type { ActivityCounts, ActivityTotals } from '@/lib/clusterNotebook';
import { countText, sumCounts } from '@/lib/activityTotals';
import { isValidInt, type ActivityNumericField } from './shared';

// Highlighting is driven entirely by cluster-notebook's ActivitySummary.isOverridden
// now (2026-09-14) -- one flag for the whole {act, part, fof} triple, not a per-field
// diff against a separately-fetched SRP value. So the row is either fully amber or not.
// highlightOverrides defaults on, but is turned off for Devotional Gatherings
// specifically (2026-10-05): cluster-notebook now has a write-back path that will
// (eventually) push an overridden DG value to SRP itself, so a manual DG override no
// longer represents a standing discrepancy worth flagging -- it's not a divergence
// waiting to be reconciled, just a value on its way there. The other three activity
// types have no such write-back yet, so they keep the amber cue.
// Amber means "doesn't match SRP" (owner 2026-12-23, #563): a typed number, or an activity made here that waits for
// SRP, or people kept on an activity here only (#568). Such a row (offSrp) is amber whatever highlightOverrides says.
// A row name that opens its list of activities (#257): a link-styled button, so the figures beside it stay inputs.
function RowLabel({ label, onOpen }: { label: string; onOpen?: () => void }) {
  if (!onOpen) return <>{label}</>;
  return (
    <button type="button" className="act-link" onClick={e => { e.stopPropagation(); onOpen(); }}>
      {label} <span aria-hidden>›</span>
    </button>
  );
}

export function ActRow({ label, userVals, onChange, onBlur, readonly, highlightOverrides = true, onOpen }: {
  label: string;
  onOpen?: () => void;
  userVals: Activity;
  onChange: (field: ActivityNumericField, v: string) => void;
  onBlur: (field: ActivityNumericField) => void;
  readonly?: boolean;
  highlightOverrides?: boolean;
}) {
  const highlighted = (highlightOverrides && !!userVals.isOverridden) || !!userVals.offSrp;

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
      <td className="row-label" style={{ textAlign: 'right', paddingLeft: 4, paddingRight: 10 }}><RowLabel label={label} onOpen={onOpen} /></td>
      <td>{field('act')}</td>
      <td>{field('part')}</td>
      <td>{field('fof')}</td>
    </tr>
  );
}

// The activities card's group view on a parent page (#189): cluster-notebook's sums over this nucleus and its child
// neighbourhoods, read only; the card puts the caption under it. Blank means no nucleus in the group has that figure.
// Also a place's (#538): the same table over its activities and its nuclei's, all SRP's.
export function GroupActivitiesTable({ totals, onOpen }: { totals: Pick<ActivityTotals, 'devotionalGathering' | 'childrensClasses' | 'juniorYouthGroups' | 'studyCircles'>; onOpen?: (code: string) => void }) {
  const educational = [totals.childrensClasses, totals.juniorYouthGroups, totals.studyCircles];
  const anyOffSrp = [...educational, totals.devotionalGathering].some(c => c.offSrp);
  const row = (label: string, c: ActivityCounts, total = false, code?: string) => {
    const cls = c.offSrp ? 'plain overridden' : 'plain';
    return (
    <tr className={total ? 'total-row' : undefined}>
      <td className="row-label" style={total ? undefined : { textAlign: 'right', paddingLeft: 4, paddingRight: 10 }}>
        <RowLabel label={label} onOpen={code && onOpen ? () => onOpen(code) : undefined} />
      </td>
      <td><input className={cls} type="text" value={countText(c.number)} readOnly /></td>
      <td><input className={cls} type="text" value={countText(c.participants)} readOnly /></td>
      <td><input className={cls} type="text" value={countText(c.participantsFof)} readOnly /></td>
    </tr>
    );
  };
  return <>
    <div className="act-table-wrap">
      <table className="act-table">
        <thead>
          <tr>
            <th className="left">Activity</th>
            <th>Number</th><th>Participants</th><th>Friends of the Faith</th>
          </tr>
        </thead>
        <tbody>
          {row("Children's Classes", totals.childrensClasses, false, 'cc')}
          {row('Junior Youth Groups', totals.juniorYouthGroups, false, 'jyg')}
          {row('Study Circles', totals.studyCircles, false, 'sc')}
          {row('Total Educational Activities', sumCounts(educational), true)}
          {row('Devotional Gatherings', totals.devotionalGathering)}
          {row('Total Activities', sumCounts([...educational, totals.devotionalGathering]), true)}
        </tbody>
      </table>
    </div>
    {anyOffSrp && <div className="sync-note">Amber: doesn&apos;t match SRP.</div>}
  </>;
}

export function TotalRow({ label, totals }: { label: string; totals: { act: number; part: number; fof: number; offSrp?: boolean } }) {
  const cls = totals.offSrp ? 'plain overridden' : 'plain';
  return (
    <tr className="total-row">
      <td className="row-label">{label}</td>
      <td><input className={cls} type="text" value={totals.act} readOnly /></td>
      <td><input className={cls} type="text" value={totals.part} readOnly /></td>
      <td><input className={cls} type="text" value={totals.fof} readOnly /></td>
    </tr>
  );
}
