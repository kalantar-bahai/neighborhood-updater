import { formatDate } from '@kalantar-bahai/activity-ui';
import type { SrpFailedCheck } from '@/lib/clusterNotebook';

// The Admin page's "People we couldn't read from SRP" (#684, owner's Q310; cluster-notebook #820 part 1): someone whose
// latest SRP check failed. One row each: the name, the reason in plain words and the date; Try again; the error behind ▶.

export function failedLine(f: SrpFailedCheck): string {
  return `${f.reason} · ${formatDate(f.failedAt.slice(0, 10))}`;
}

// For Administrators and CSOs (only they get the list): what failed, as cluster-notebook and SRP put it.
export function detailLines(f: SrpFailedCheck): string[] {
  return [f.errorKind, f.errorDetail].filter((x): x is string => Boolean(x));
}

// A failed check isn't asked again until retryAfter (cluster-notebook #368): how long that is, or null once it may be.
export function retryWait(f: SrpFailedCheck, now: Date): string | null {
  if (!f.retryAfter) return null;
  const ms = Date.parse(f.retryAfter) - now.getTime();
  return ms > 0 ? `in ${Math.ceil(ms / 60_000)} min` : null;
}

// What the check Try again asked for has come to (personSrpActivities.status): still waiting, read (they leave the
// list), or failed again (they come back with the new date).
export function checkOutcome(status: string | null | undefined): 'waiting' | 'read' | 'failed' {
  if (status === 'DONE' || status === 'NOT_FOUND') return 'read';
  if (status === 'FAILED') return 'failed';
  return 'waiting';
}

// The rows to draw. cluster-notebook drops someone as soon as a new check is queued (coordinator, 2026-12-31), so whoever
// is being checked is kept here, as waiting, until their check ends; oldest failure first, as cluster-notebook sorts.
export function withWaiting(list: SrpFailedCheck[] | null, waiting: Record<string, SrpFailedCheck>): { check: SrpFailedCheck; waiting: boolean }[] {
  const listed = (list ?? []).filter(f => !waiting[f.person.id]).map(check => ({ check, waiting: false }));
  const kept = Object.values(waiting).map(check => ({ check, waiting: true }));
  return [...kept, ...listed].sort((a, b) => Date.parse(a.check.failedAt) - Date.parse(b.check.failedAt));
}
