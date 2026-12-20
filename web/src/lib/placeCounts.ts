import type { PlaceShow } from './nucleusUrl';
import type { EstimateKey } from '@/components/detail/shared';

// The counts of a locality's or cluster's page (#494): people on record, each once, never estimates.
export type PlaceFigureKey = Exclude<EstimateKey, 'totalPop'>;
export type PlaceCountRow = PlaceShow & Record<PlaceFigureKey, number>;

// cluster-notebook gives every combination at once, in no promised order.
export function countsFor(rows: PlaceCountRow[], show: PlaceShow): PlaceCountRow | null {
  return rows.find(r => r.side === show.side && r.registered === show.registered) ?? null;
}

// The figures as the circle and the Overview show them: blank until they're in, and 0 only when it is 0.
export function placeFigures(row: PlaceCountRow | null): (key: PlaceFigureKey) => string {
  return key => (row ? String(row[key]) : '');
}
