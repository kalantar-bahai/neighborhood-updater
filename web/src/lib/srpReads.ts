// The Admin page's "SRP reads" card (#264): per locality, when SRP was last read in full and its rosters, and any read
// open now. A paused read blocks every read of its locality until it is resumed or abandoned, so it stands out. Since
// #311 an Administrator can ask for a read, and resume or abandon a paused one, from the card.
import type { ClusterRead, LocalityRead, SrpCount, SrpReadGroup, SrpReadLocality, SrpReadRequest, SrpReadWhat, SrpSkipReason } from './clusterNotebook/admin';
import { leftOutCount } from './srpLeftOut';

// What can be asked for (#468, owner 2026-12-18): Everything first (the default); a count writes nothing, so it can be
// asked of any locality held.
export type ReadChoice = SrpReadWhat | 'COUNT';
export const READ_CHOICES: { key: ReadChoice; label: string }[] = [
  { key: 'EVERYTHING', label: 'Everything' }, { key: 'NEIGHBOURHOODS', label: 'Neighborhoods' },
  { key: 'NEIGHBOURHOODS_AND_PEOPLE', label: 'Neighborhoods + people' }, { key: 'ACTIVITIES', label: 'Activities' },
  { key: 'ROSTERS', label: 'Participants only' }, { key: 'COUNT', label: 'Count only' },
];
export const NOT_OPEN_TEXT = 'Not open for reading yet. Count only works.';
// The Locality menu: every locality held, whatever is to be read (owner 2026-12-18). Chosen at the start: the first
// that can be read.
export const byName = (all: SrpReadLocality[]) => [...all].sort((a, b) => a.locality.localeCompare(b.locality));
export const firstChoice = (all: SrpReadLocality[]): string | undefined => {
  const sorted = byName(all);
  return (sorted.find(l => l.readable) ?? sorted[0])?.locality;
};
export const canAsk = (l: SrpReadLocality, what: ReadChoice) => what === 'COUNT' || l.readable;

// All localities, those never read too (owner 2026-12-18). Skipped, and said: those not open for reading yet; those
// with hand-made neighborhoods, to be compared with SRP's first; and those with a request open. Since #554 a read is one
// cluster read, which cluster-notebook files and skips (skipLines says what it left out); this is the card's preview,
// and a count still asks for these one by one.
export function allLocalities(all: SrpReadLocality[], what: ReadChoice): { ask: string[]; handMade: string[]; open: string[]; notOpen: string[] } {
  const out = { ask: [] as string[], handMade: [] as string[], open: [] as string[], notOpen: [] as string[] };
  for (const l of byName(all)) {
    const to = !canAsk(l, what) ? out.notOpen : l.openRequest ? out.open : what !== 'COUNT' && l.handMadePlaces.length > 0 ? out.handMade : out.ask;
    to.push(l.locality);
  }
  return out;
}

// The button under the menus says what it will do (#480). locality: null for all of them.
export function askText(locality: string | null, what: ReadChoice): string {
  return `${what === 'COUNT' ? 'Count' : 'Read'} ${locality ?? 'all localities'}`;
}

// What was refused when several localities were asked for: each reason once, with its localities.
export function refusalLines(refused: { locality: string; error: string }[]): string[] {
  return [...new Set(refused.map(r => r.error))].map(e => `${refused.filter(r => r.error === e).map(r => r.locality).join(', ')}: ${e}`);
}

export const HAND_MADE_TEXT = 'It has hand-made neighborhoods. Compare them with SRP first.';
export const earlierPartText = (what: ReadChoice) =>
  what === 'ROSTERS' ? 'Read neighborhoods, people and activities first.' : 'Read neighborhoods and people first.';

// A read the worker hasn't taken up after this long gets a hint why (#315). Before it, sending queued changes (e.g. 120
// entries) can hold a read up for a good while, so a shorter wait is shown only as the time waited. The hint is plain,
// not a warning: a busy worker isn't an error.
export const WAITING_MINUTES = 30;
const WAITING_HINT = 'The worker may be busy sending changes, or suspended.';

// What a pending read is waiting behind. Confirmed with cluster-notebook 2026-12-05: one worker runs one read at a time,
// across all localities and clusters, oldest first; a paused or failed read doesn't hold the others, except a pause
// that holds every read (holdsAllReads, cluster-notebook #601, 2026-12-23) until it is resumed or abandoned.
export type ReadBlocker = { kind: 'running' | 'holding'; locality: string } | null;

// A request's place in words: a read of the cluster itself has a label as its locality.
const CLUSTER_READ = 'Cluster and localities';
const placeOf = (r: SrpReadRequest) => r.kind === 'LOCALITY_IMPORT' ? CLUSTER_READ : r.locality;

export function readBlocker(reads: LocalityRead[], requests: SrpReadRequest[]): ReadBlocker {
  // A pending read the worker has taken up (sending changes first, #317) is next, like a running one.
  const running = requests.find(r => r.status === 'running' || (r.status === 'pending' && r.sendingChangesSince));
  const runningAt = running ? placeOf(running) : reads.find(r => r.openStatus === 'running')?.locality;
  if (runningAt) return { kind: 'running', locality: runningAt };
  const holding = requests.find(r => r.status === 'paused' && r.holdsAllReads)?.locality
    ?? reads.find(r => r.openStatus === 'paused' && r.holdsAllReads)?.locality;
  return holding ? { kind: 'holding', locality: holding } : null;
}

const queuedText = (locality: string) => locality === CLUSTER_READ ? 'starts after the cluster and locality details are updated.' : `starts after the ${locality} read finishes.`;
const holdingText = (locality: string) => `the ${locality} read is paused and must be resumed or abandoned first.`;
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

// The last-read line under the menus: the chosen locality's, or for all localities (null) the one read longest ago.
export function lastReadLine(reads: LocalityRead[], locality: string | null, now: Date): string {
  if (locality === null) {
    const read = reads.filter(r => r.lastDoneAt).sort((a, b) => a.lastDoneAt!.localeCompare(b.lastDoneAt!));
    return read.length ? `Oldest: ${read[0].locality}, ${sinceText(read[0].lastDoneAt, now)}` : 'Never read';
  }
  const r = reads.find(x => x.locality === locality);
  return r?.lastDoneAt ? `Last read: ${sinceText(r.lastDoneAt, now)} · Participants: ${sinceText(r.lastRostersReadAt, now)}` : 'Never read';
}

// A locality's last read with its open request, also for one never read (lastReads may not list it).
export function openRead(l: SrpReadLocality, reads: LocalityRead[]): LocalityRead {
  const open = l.openRequest;
  const last = reads.find(r => r.locality === l.locality) ?? {
    cluster: '', locality: l.locality, lastFinishedAt: null, lastStatus: null, lastDoneAt: null, lastFullRostersAt: null, lastRequestedBy: null, lastRostersReadAt: null,
  };
  return {
    ...last, openStatus: open?.status ?? null, pausedReason: open?.pausedReason ?? null, openRequestId: open?.id ?? null,
    openRequestedAt: open?.requestedAt ?? null, openStartedAt: open?.startedAt ?? null, holdsAllReads: open?.holdsAllReads ?? false,
  };
}

export type ReadRow = { locality: string; note: string | null; tone: 'ok' | 'warn' | 'paused' };

// sendingSince: the open request's sendingChangesSince, when the worker is sending queued changes before it.
export function readRow(r: LocalityRead, now: Date, blocker: ReadBlocker = null, sendingSince: string | null = null): ReadRow {
  const base = { locality: r.locality };
  if (r.openStatus === 'paused') {
    const why = r.pausedReason?.trim() ? `: ${r.pausedReason.trim()}` : '';
    const held = r.holdsAllReads ? 'No reads run, of any locality,' : 'No reads of this locality run';
    return { ...base, tone: 'paused', note: `A read is paused${why}. ${held} until it is resumed or abandoned.` };
  }
  if (r.openStatus === 'running') {
    return { ...base, tone: 'ok', note: sendingSince ? 'A read is running now; sending queued changes before its next part.' : 'A read is running now.' };
  }
  if (r.openStatus === 'pending' && sendingSince) return { ...base, tone: 'ok', note: sendingText(sendingSince, now) };
  if (r.openStatus === 'pending' && blocker && blocker.locality !== r.locality) {
    return blocker.kind === 'running'
      ? { ...base, tone: 'ok', note: `A read is queued: it ${queuedText(blocker.locality)}` }
      : { ...base, tone: 'warn', note: `A read is waiting: ${holdingText(blocker.locality)}` };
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
  // locality: null for a read of the cluster itself.
  id: string; locality: string | null; what: string; when: string; by: string | null;
  status: string; detail: string | null; tone: 'ok' | 'warn' | 'paused';
  // Parts read over all of them, while running.
  progress?: number;
  canResume: boolean; canAbandon: boolean; canCancel: boolean;
  // Records a finished read left out, when known and not 0 (#488).
  leftOut?: number;
};

const STATUS: Record<string, string> = { pending: 'Waiting', running: 'Running', paused: 'Paused', done: 'Done', failed: 'Failed', abandoned: 'Abandoned' };

// What a count found, on one line and without names (coordinator 2026-12-18).
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const countText = (c: SrpCount) => [
  many(c.focusNeighbourhoods.length, 'neighborhood', 'neighborhoods'),
  `${many(c.people, 'person', 'people')} (${c.untaggedPeople} not tagged)`,
  many(c.childrensClasses + c.juniorYouthGroups + c.studyCircles, 'activity', 'activities'),
].join(' · ');

function askedFor(r: SrpReadRequest): string {
  if (r.kind === 'COUNT') return 'Count';
  if (r.kind === 'LOCALITY_IMPORT') return CLUSTER_READ;
  const what = READ_CHOICES.find(c => c.key === r.what)?.label ?? 'Read';
  return r.fullRosters ? `${what}, with full rosters` : what;
}

// What a read of the cluster changed, without zeros; names only for what someone should look at (owner 2026-12-18).
function clusterText(c: ClusterRead): string {
  const parts = [
    c.added.length > 0 && `${c.added.length} added`,
    c.updated.length > 0 && `${c.updated.length} updated`,
    c.clusterUpdated && 'cluster details updated',
    c.notInSrp.length > 0 && `${c.notInSrp.length} no longer in SRP: ${c.notInSrp.join(', ')}`,
    c.skipped.length > 0 && `${c.skipped.length} skipped: ${c.skipped.join(', ')}`,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'no changes';
}

// One line of the card's recent requests. count: the locality's last count, shown on the request it came from.
export function requestRow(r: SrpReadRequest, now: Date, blocker: ReadBlocker = null, count: SrpCount | null = null): RequestRow {
  const by = r.requestedBy === 'schedule' ? 'the schedule' : r.requestedBy === 'worker-cli' ? 'the worker' : r.requestedBy || null;
  const row: RequestRow = {
    id: r.id, locality: r.kind === 'LOCALITY_IMPORT' ? null : r.locality, what: askedFor(r), when: agoText(r.requestedAt, now), by,
    status: r.status === 'abandoned' && !r.startedAt ? 'Cancelled' : STATUS[r.status] ?? r.status, detail: null, tone: 'ok',
    // cluster-notebook resumes a paused or a failed read, and abandons a paused one or one still pending. Pending always
    // means never started (a resumed read goes back to running), so that is a Cancel here (#481).
    canResume: r.status === 'paused' || r.status === 'failed', canAbandon: r.status === 'paused', canCancel: r.status === 'pending',
  };
  if (r.status === 'done' && r.clusterRead) return { ...row, status: CLUSTER_READ, what: clusterText(r.clusterRead) };
  if (r.kind === 'COUNT' && r.status === 'done' && count?.requestId === r.id) return { ...row, status: 'Count', what: countText(count) };
  const leftOut = r.status === 'done' ? leftOutCount(r.parts) : null;
  if (leftOut) return { ...row, leftOut };
  if (r.status === 'running' && r.parts.length === 0) return row;
  if (r.status === 'running') {
    const done = r.parts.filter(p => p.done).length;
    const part = r.sendingChangesSince ? ' · sending queued changes first' : r.currentPart ? ` · ${r.currentPart.replaceAll('-', ' ')}` : '';
    return { ...row, detail: `${done} of ${r.parts.length} parts${part}`, progress: done / r.parts.length };
  }
  if (r.status === 'paused') {
    const detail = [r.pausedReason?.trim(), r.holdsAllReads && 'Holds every read.'].filter(Boolean).join(' · ');
    return { ...row, tone: 'paused', detail: detail || null };
  }
  if (r.status === 'failed') return { ...row, tone: 'warn', detail: r.error?.trim() || null };
  // The worker has taken this read up, so it is next whatever else is open.
  if (r.status === 'pending' && r.sendingChangesSince) return { ...row, status: 'Sending changes', detail: sendingText(r.sendingChangesSince, now) };
  if (r.status === 'pending' && blocker && blocker.locality !== placeOf(r)) {
    return blocker.kind === 'running'
      ? { ...row, status: 'Queued', detail: capital(queuedText(blocker.locality)) }
      : { ...row, tone: 'warn', detail: capital(holdingText(blocker.locality)) };
  }
  if (r.status === 'pending' && !r.startedAt) {
    const waited = waitedText(r.requestedAt, now);
    const status = waited ? `Waiting ${waited}` : row.status;
    return minutesSince(r.requestedAt, now) >= WAITING_MINUTES ? { ...row, status, detail: WAITING_HINT } : { ...row, status };
  }
  return row;
}

// A cluster read (#554, cluster-notebook #596/#601): one row for the group, over its localities' requests. Resume and
// abandon stay on each locality's own row.
const firstAt = (g: SrpReadGroup, status: string) => g.requests.find(r => r.status === status)?.locality;

export function groupRow(g: SrpReadGroup, now: Date): RequestRow {
  const total = g.requests.length;
  const at = (['running', 'paused', 'failed'] as const).map(s => [s, firstAt(g, s)] as const).find(([, l]) => l);
  const status = g.done ? 'Done' : g.counts.paused > 0 ? 'Paused' : g.counts.running > 0 ? 'Running' : 'Waiting';
  const what = READ_CHOICES.find(c => c.key === g.what)?.label ?? 'Read';
  return {
    id: g.id, locality: 'All localities', what: g.fullRosters ? `${what}, with full rosters` : what, when: agoText(g.requestedAt, now),
    by: g.requestedBy || null, status, detail: `${g.counts.done} of ${total} localities done${at ? ` · ${at[0]}: ${at[1]}` : ''}`,
    tone: g.counts.paused > 0 ? 'paused' : g.counts.failed > 0 ? 'warn' : 'ok',
    ...(g.done || total === 0 ? {} : { progress: g.counts.done / total }),
    canResume: false, canAbandon: false, canCancel: false,
  };
}

// What a cluster read left out, in the words the card uses before it is asked for: each reason once, with its
// localities (those not open for reading as a count: there can be many).
const SKIPPED: Record<SrpSkipReason, (what: ReadChoice) => string> = {
  REQUEST_OPEN: () => 'already asked for', NOT_READABLE: () => 'not open for reading yet', HAND_MADE_PLACES: () => 'hand-made neighborhoods',
  EARLIER_PART_NEVER_READ: what => earlierPartText(what).replace(/ first\.$/, ' first').replace(/^R/, 'r'),
};
export function skipLines(skipped: SrpReadGroup['skipped'], what: ReadChoice): string[] {
  return (Object.keys(SKIPPED) as SrpSkipReason[]).flatMap(reason => {
    const at = skipped.filter(s => s.reason === reason).map(s => s.locality);
    if (at.length === 0) return [];
    return [`Skipped, ${SKIPPED[reason](what)}: ${reason === 'NOT_READABLE' ? at.length : at.join(', ')}.`];
  });
}

// Before a read of all localities (#559): how many of them it reads for the first time, from cluster-notebook's plan
// (their #604). Nothing for none, or while it isn't known.
export function firstReadsText(n: number | null): string | null {
  return n ? `Includes ${n} first read${n === 1 ? '' : 's'}.` : null;
}
