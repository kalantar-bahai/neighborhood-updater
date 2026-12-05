// The Admin page's "SRP reads" card (#264): per locality, when SRP was last read in full and its rosters, and any read
// open now. A paused read blocks every read of its locality until it is resumed or abandoned, so it stands out. Since
// #311 an Administrator can ask for a read, and resume or abandon a paused one, from the card.
import type { LocalityRead, SrpReadRequest } from './clusterNotebook/admin';

// A read the worker hasn't taken up after this long is probably waiting on a suspended worker.
export const WAITING_MINUTES = 5;
const WAITING_NOTE = 'waiting for the worker (it may be suspended).';

const minutesSince = (iso: string | null, now: Date) => iso ? (now.getTime() - new Date(iso).getTime()) / 60_000 : 0;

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
    return { ...base, tone: 'paused', note: `A read is paused${why}. No reads of this locality run until it is resumed or abandoned.` };
  }
  if (r.openStatus === 'running') return { ...base, tone: 'ok', note: 'A read is running now.' };
  if (r.openStatus === 'pending' && !r.openStartedAt && minutesSince(r.openRequestedAt, now) >= WAITING_MINUTES) {
    return { ...base, tone: 'warn', note: `A read is ${WAITING_NOTE}` };
  }
  if (r.openStatus === 'pending') return { ...base, tone: 'ok', note: 'A read is waiting to start.' };
  if (r.lastStatus === 'failed' || r.lastStatus === 'abandoned') {
    return { ...base, tone: 'warn', note: `The last read ${r.lastStatus === 'failed' ? 'failed' : 'was abandoned'} (${sinceText(r.lastFinishedAt, now)}).` };
  }
  return { ...base, tone: 'ok', note: null };
}

// Like sinceText, but in minutes for the last hour: a request asked for a moment ago.
export function agoText(iso: string, now: Date): string {
  const minutes = Math.floor(minutesSince(iso, now));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  return sinceText(iso, now);
}

export type RequestRow = {
  id: string; locality: string; what: string; when: string; by: string | null;
  status: string; detail: string | null; tone: 'ok' | 'warn' | 'paused';
  // Parts read over all of them, while running.
  progress?: number;
  canResume: boolean; canAbandon: boolean;
};

const STATUS: Record<string, string> = { pending: 'Waiting', running: 'Running', paused: 'Paused', done: 'Done', failed: 'Failed', abandoned: 'Abandoned' };

// One line of the card's recent requests.
export function requestRow(r: SrpReadRequest, now: Date): RequestRow {
  const by = r.requestedBy === 'schedule' ? 'the schedule' : r.requestedBy === 'worker-cli' ? 'the worker' : r.requestedBy || null;
  const row: RequestRow = {
    id: r.id, locality: r.locality, what: r.fullRosters ? 'Read with full rosters' : 'Read', when: agoText(r.requestedAt, now), by,
    status: STATUS[r.status] ?? r.status, detail: null, tone: 'ok',
    // cluster-notebook resumes a paused or a failed read, and abandons only a paused one.
    canResume: r.status === 'paused' || r.status === 'failed', canAbandon: r.status === 'paused',
  };
  if (r.status === 'running') {
    const done = r.parts.filter(p => p.done).length;
    const part = r.currentPart ? ` · ${r.currentPart.replaceAll('-', ' ')}` : '';
    return { ...row, detail: `${done} of ${r.parts.length} parts${part}`, progress: r.parts.length ? done / r.parts.length : 0 };
  }
  if (r.status === 'paused') return { ...row, tone: 'paused', detail: r.pausedReason?.trim() || null };
  if (r.status === 'failed') return { ...row, tone: 'warn', detail: r.error?.trim() || null };
  if (r.status === 'pending' && !r.startedAt && minutesSince(r.requestedAt, now) >= WAITING_MINUTES) {
    return { ...row, tone: 'warn', detail: WAITING_NOTE[0].toUpperCase() + WAITING_NOTE.slice(1) };
  }
  return row;
}
