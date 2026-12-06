// A person's activities as SRP lists them (#323), under the activities from the lists we read. SRP gives no activity
// name or facilitators, so each item reads "Grade 1, children's class, Westbrook (not read here), completed 2023-01"
// (coordinator, 2026-12-06). Entries already shown from our own lists are left out.
import type { PersonSrpActivities, SrpActivityEntry, SrpActivityItem } from './clusterNotebook';
import { agoText, sinceText } from './srpReads';

const TYPES: Record<string, string> = { cc: "children's class", jyg: 'junior youth group', sc: 'study circle' };
const ROLES: Record<SrpActivityItem['role'], string | null> = { PARTICIPANT: null, FACILITATOR: 'facilitator', CO_FACILITATOR: 'co-facilitator' };

export const srpCheckPending = (s: PersonSrpActivities | null) => s?.status === 'PENDING' || s?.status === 'RUNNING';

export function srpStatusText(s: PersonSrpActivities | null, now: Date): string {
  if (!s) return 'Checking SRP…';
  if (s.error === 'NOT_IN_SRP') return "This person isn't in SRP yet.";
  if (s.status === 'PENDING' && !s.startedAt) {
    // A check normally starts within seconds; a longer wait means the worker is busy or suspended.
    const asked = agoText(s.requestedAt, now);
    return asked === 'just now' ? 'Checking SRP…' : `Checking SRP… waiting for the worker (asked ${asked})`;
  }
  if (s.status === 'PENDING' || s.status === 'RUNNING') return 'Checking SRP…';
  if (s.status === 'NOT_FOUND') return "SRP doesn't have this person.";
  if (s.status === 'FAILED') return "Couldn't check SRP. Open this again to try again.";
  return s.checkedAt ? `Checked in SRP ${agoText(s.checkedAt, now)}` : 'Checked in SRP';
}

const month = (date: string) => date.slice(0, 7);

function itemLine(e: SrpActivityEntry, where: string, i: SrpActivityItem): string {
  const when = i.completed ? (i.completedDate ? `completed ${month(i.completedDate)}` : 'completed')
    : i.startDate ? `started ${month(i.startDate)}` : null;
  return [i.title, TYPES[e.type] ?? e.type, where, ROLES[i.role], when].filter(Boolean).join(', ');
}

export type SrpEntryView = { key: string; lines: string[]; note: string | null };

// ownIds: the activities already listed from our own rosters.
export function srpActivityEntries(entries: SrpActivityEntry[], ownIds: Set<string>, now: Date): SrpEntryView[] {
  return entries.filter(e => !e.activityId || !ownIds.has(e.activityId)).map((e, n) => {
    const where = [e.locality, e.notReadHere ? '(not read here)' : null].filter(Boolean).join(' ');
    const type = TYPES[e.type] ?? e.type;
    return {
      key: e.activityId ?? `${e.locality}:${e.type}:${n}`,
      lines: e.items.length ? e.items.map(i => itemLine(e, where, i)) : [[type[0].toUpperCase() + type.slice(1), where].filter(Boolean).join(', ')],
      note: e.notOnOurRoster ? `Not on our list for this activity (read ${sinceText(e.rostersReadAt, now)}).` : null,
    };
  });
}

// When a finished check shows nothing: total is how many entries SRP gave.
export const srpEmptyText = (total: number) => total ? 'SRP lists nothing beyond the activities above.' : 'SRP lists no activities for them.';
