import type { PersonSummary } from './clusterNotebook';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

// Notes on people (Q194, owner: yes, 2026-12-12).
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "12 Dec · Ada Example" (the sketch); the year only when not this one; the author left out when unknown.
export function noteHeading(n: { createdAt: string; author: PersonSummary | null }, today: string): string {
  // In the reader's own time zone: a note written late in the evening keeps its day.
  const at = new Date(n.createdAt);
  const y = at.getFullYear();
  const date = `${at.getDate()} ${MONTHS[at.getMonth()]}${String(y) === today.slice(0, 4) ? '' : ` ${y}`}`;
  return n.author ? `${date} · ${individualDisplayName(n.author)}` : date;
}

// Grey for the app's own words only (owner, 2026-12-13): "Added: <text>" carries the user's, so it reads like a typed
// note. cluster-notebook says which (hasUserText, their #449).
export function noteIsGrey(n: { hasUserText: boolean }): boolean {
  return !n.hasUserText;
}
