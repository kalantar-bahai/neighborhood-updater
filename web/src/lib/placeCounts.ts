import type { PlaceShow } from './nucleusUrl';
import type { ActivityTotals } from './clusterNotebook/nuclei';
import type { EstimateKey } from '@/components/detail/shared';

// The counts of a locality's or cluster's page (#494): people on record, each once, never estimates.
export type PlaceFigureKey = Exclude<EstimateKey, 'totalPop'>;
// activitiesRunning is the same whatever `registered` is: that describes people.
export type PlaceCountRow = PlaceShow & Record<PlaceFigureKey | 'people' | 'families' | 'activitiesRunning', number>;

// cluster-notebook gives every combination at once, in no promised order.
export function countsFor(rows: PlaceCountRow[], show: PlaceShow): PlaceCountRow | null {
  return rows.find(r => r.side === show.side && r.registered === show.registered) ?? null;
}

// The figures as the circle and the Overview show them: blank until they're in, and 0 only when it is 0.
export function placeFigures(row: PlaceCountRow | null): (key: PlaceFigureKey) => string {
  return key => (row ? String(row[key]) : '');
}

// A list card's title with its number, once that is in. The activities' says so when the registered switch is on,
// which doesn't change it, so it can't be taken for a filtered one.
export function listTitle(title: string, n: number | undefined): string {
  return n === undefined ? title : `${title} · ${n.toLocaleString('en-US')}`;
}
export function activitiesTitle(row: PlaceCountRow | null): string {
  const title = listTitle('Activities', row?.activitiesRunning);
  return row && row.registered !== 'ALL' ? `${title}, registered or not` : title;
}

// With the counts, since a new record changes them too (#496): the average at each Feast over 3 months and Holy Day over
// 12, over the place and every nucleus in it. Null when nothing is recorded.
// The activities table's figures (#538; cluster-notebook #564, confirmed 2026-12-20): ActivityTotals without byNucleus, all
// SRP's, for each side of the page's switch. Devotional gatherings come from SRP's locality record, null under Not in a nucleus.
export type PlaceActivityTotals = Pick<ActivityTotals, 'devotionalGathering' | 'childrensClasses' | 'juniorYouthGroups' | 'studyCircles'>;
export type PlaceCounts = {
  counts: PlaceCountRow[]; feastAverage: number | null; holyDayAverage: number | null;
  everyone?: PlaceActivityTotals; notInNucleus?: PlaceActivityTotals;
};

export function activityTotalsFor(c: PlaceCounts | null, side: PlaceShow['side']): PlaceActivityTotals | null {
  return (side === 'EVERYONE' ? c?.everyone : c?.notInNucleus) ?? null;
}
