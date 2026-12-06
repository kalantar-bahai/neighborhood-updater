// The Admin page's "SRP reads" card (#264): per locality, when SRP was last read in full and its rosters, and any read
// open now. A paused read blocks every read of its locality until it is resumed or abandoned, so it stands out. Since
// #311 an Administrator can ask for a read, and resume or abandon a paused one, from the card.
import type { LocalityRead, SrpReadRequest } from './clusterNotebook/admin';

// A read the worker hasn't taken up after this long gets a hint why (#315). Before it, sending queued changes (e.g. 120
// entries) can hold a read up for a good while, so a shorter wait is shown only as the time waited. The hint is plain,
// not a warning: a busy worker isn't an error.
export const WAITING_MINUTES = 30;
const WAITING_HINT = 'The worker may be busy sending changes, or suspended.';

// What a pending read is waiting behind. Confirmed with cluster-notebook 2026-12-05: one worker runs one read at a time,
// across all localities and clusters, oldest first; a paused or failed read doesn't hold the others, except a pause for
// "tagging stopped", which holds every read until it is resumed or abandoned.
export type ReadBlocker = { kind: 'running' | 'tagging'; locality: string } | null;

const isTaggingStopped = (reason: string | null) => !!reason?.trim().toLowerCase().startsWith('tagging stopped');

export function readBlocker(reads: LocalityRead[], requests: SrpReadRequest[]): ReadBlocker {
  // A pending read the worker has taken up (sending changes first, #317) is next, like a running one.
  const running = requests.find(r => r.status === 'running' || (r.status === 'pending' && r.sendingChangesSince))?.locality
    ?? reads.find(r => r.openStatus === 'running')?.locality;
  if (running) return { kind: 'running', locality: running };
  const tagging = requests.find(r => r.status === 'paused' && isTaggingStopped(r.pausedReason))?.locality
    ?? reads.find(r => r.openStatus === 'paused' && isTaggingStopped(r.pausedReason))?.locality;
  return tagging ? { kind: 'tagging', locality: tagging } : null;
}

const queuedText = (locality: string) => `starts after the ${locality} read finishes.`;
const taggingText = (locality: string) => `the ${locality} read is paused (tagging stopped) and must be resumed or abandoned first.`;
// The worker is sending queued changes before this read (#317), for how long so far.
const sendingText = (since: string, now: Date) => {
  const waited = waitedText(since, now);
  return `Sending queued changes before the read…${waited ? ` (${waited} so far)` : ''}`;
};
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

const minutesSince = (iso: string | null, now: Date) => iso ? (now.getTime() - new Date(iso).getTime()) / 60_000 : 0;

// How long a read has waited, "12 min" or "1 h 45 min"; null under a minute.
function waitedText(iso: string | null, now: Date): string | null {
  const minutes = Math.floor(minutesSince(iso, now));
  if (minutes < 1) return null;
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ''}`;
}

export function sinceText(iso: string | null, now: Date): string {
  if (!iso) return 'never';
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 60) return 'just now';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

export type ReadRow = {
  locality: string; lastRead: string; rosters: string;
  // When rosters (activity lists) were last read, and a hint when they are older than the last read (#321).
  rostersRead: string; rostersHint: string | null;
  note: string | null; tone: 'ok' | 'warn' | 'paused';
};

// A read that skipped rosters leaves activity lists older than the last read; say so when it's by an hour or more.
function rostersHint(r: LocalityRead, now: Date): string | null {
  if (!r.lastDoneAt) return null;
  if (!r.lastRostersReadAt) return 'Rosters have never been read, so activity lists are empty or out of date.';
  const behind = new Date(r.lastDoneAt).getTime() - new Date(r.lastRostersReadAt).getTime();
  return behind >= 3_600_000 ? `Later reads skipped the rosters, so activity lists are as of ${sinceText(r.lastRostersReadAt, now)}.` : null;
}

// sendingSince: the open request's sendingChangesSince, when the worker is sending queued changes before it.
export function readRow(r: LocalityRead, now: Date, blocker: ReadBlocker = null, sendingSince: string | null = null): ReadRow {
  const base = {
    locality: r.locality, lastRead: sinceText(r.lastDoneAt, now), rosters: sinceText(r.lastFullRostersAt, now),
    rostersRead: sinceText(r.lastRostersReadAt, now), rostersHint: rostersHint(r, now),
  };
  if (r.openStatus === 'paused') {
    const why = r.pausedReason?.trim() ? `: ${r.pausedReason.trim()}` : '';
    const held = isTaggingStopped(r.pausedReason) ? 'No reads run, of any locality,' : 'No reads of this locality run';
    return { ...base, tone: 'paused', note: `A read is paused${why}. ${held} until it is resumed or abandoned.` };
  }
  if (r.openStatus === 'running') {
    return { ...base, tone: 'ok', note: sendingSince ? 'A read is running now; sending queued changes before its next part.' : 'A read is running now.' };
  }
  if (r.openStatus === 'pending' && sendingSince) return { ...base, tone: 'ok', note: sendingText(sendingSince, now) };
  if (r.openStatus === 'pending' && blocker && blocker.locality !== r.locality) {
    return blocker.kind === 'running'
      ? { ...base, tone: 'ok', note: `A read is queued: it ${queuedText(blocker.locality)}` }
      : { ...base, tone: 'warn', note: `A read is waiting: ${taggingText(blocker.locality)}` };
  }
  if (r.openStatus === 'pending') {
    const waited = r.openStartedAt ? null : waitedText(r.openRequestedAt, now);
    if (!waited) return { ...base, tone: 'ok', note: 'A read is waiting to start.' };
    return minutesSince(r.openRequestedAt, now) >= WAITING_MINUTES
      ? { ...base, tone: 'ok', note: `A read has been waiting ${waited}. ${WAITING_HINT}` }
      : { ...base, tone: 'ok', note: `A read has been waiting ${waited}.` };
  }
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
export function requestRow(r: SrpReadRequest, now: Date, blocker: ReadBlocker = null): RequestRow {
  const by = r.requestedBy === 'schedule' ? 'the schedule' : r.requestedBy === 'worker-cli' ? 'the worker' : r.requestedBy || null;
  const row: RequestRow = {
    id: r.id, locality: r.locality, what: r.fullRosters ? 'Read with full rosters' : 'Read', when: agoText(r.requestedAt, now), by,
    status: STATUS[r.status] ?? r.status, detail: null, tone: 'ok',
    // cluster-notebook resumes a paused or a failed read, and abandons only a paused one.
    canResume: r.status === 'paused' || r.status === 'failed', canAbandon: r.status === 'paused',
  };
  if (r.status === 'running') {
    const done = r.parts.filter(p => p.done).length;
    const part = r.sendingChangesSince ? ' · sending queued changes first' : r.currentPart ? ` · ${r.currentPart.replaceAll('-', ' ')}` : '';
    return { ...row, detail: `${done} of ${r.parts.length} parts${part}`, progress: r.parts.length ? done / r.parts.length : 0 };
  }
  if (r.status === 'paused') return { ...row, tone: 'paused', detail: r.pausedReason?.trim() || null };
  if (r.status === 'failed') return { ...row, tone: 'warn', detail: r.error?.trim() || null };
  // The worker has taken this read up, so it is next whatever else is open.
  if (r.status === 'pending' && r.sendingChangesSince) return { ...row, status: 'Sending changes', detail: sendingText(r.sendingChangesSince, now) };
  if (r.status === 'pending' && blocker && blocker.locality !== r.locality) {
    return blocker.kind === 'running'
      ? { ...row, status: 'Queued', detail: capital(queuedText(blocker.locality)) }
      : { ...row, tone: 'warn', detail: capital(taggingText(blocker.locality)) };
  }
  if (r.status === 'pending' && !r.startedAt) {
    const waited = waitedText(r.requestedAt, now);
    const status = waited ? `Waiting ${waited}` : row.status;
    return minutesSince(r.requestedAt, now) >= WAITING_MINUTES ? { ...row, status, detail: WAITING_HINT } : { ...row, status };
  }
  return row;
}
