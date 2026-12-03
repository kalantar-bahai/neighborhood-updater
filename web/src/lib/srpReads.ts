// The Admin page's "SRP reads" card (#264): per locality, when SRP was last read in full and its rosters, and any read
// open now. A paused read blocks every read of its locality until an administrator resumes or abandons it (worker CLI;
// not from the app), so it stands out.
import type { LocalityRead } from './clusterNotebook/admin';

export function sinceText(iso: string | null, now: Date): string {
  if (!iso) return 'never';
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 60) return 'just now';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

export type ReadRow = { locality: string; lastRead: string; rosters: string; note: string | null; tone: 'ok' | 'warn' | 'paused' };

export function readRow(r: LocalityRead, now: Date): ReadRow {
  const base = { locality: r.locality, lastRead: sinceText(r.lastDoneAt, now), rosters: sinceText(r.lastFullRostersAt, now) };
  if (r.openStatus === 'paused') {
    const why = r.pausedReason?.trim() ? `: ${r.pausedReason.trim()}` : '';
    return { ...base, tone: 'paused', note: `A read is paused${why}. No reads of this locality run until an administrator resumes or abandons it.` };
  }
  if (r.openStatus === 'running') return { ...base, tone: 'ok', note: 'A read is running now.' };
  if (r.openStatus === 'pending') return { ...base, tone: 'ok', note: 'A read is waiting to start.' };
  if (r.lastStatus === 'failed' || r.lastStatus === 'abandoned') {
    return { ...base, tone: 'warn', note: `The last read ${r.lastStatus === 'failed' ? 'failed' : 'was abandoned'} (${sinceText(r.lastFinishedAt, now)}).` };
  }
  return { ...base, tone: 'ok', note: null };
}
