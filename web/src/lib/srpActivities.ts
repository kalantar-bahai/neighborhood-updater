// A person's activities as SRP lists them (#323), under the activities from the lists we read. SRP gives no activity
// name or facilitators, so each item reads "Grade 1, children's class, Westbrook (not read here), completed 2023-01"
// (coordinator, 2026-12-06). Entries already shown from our own lists are left out.
import { NO_START_DATE } from './activityDates';
import type { PersonSrpActivities, SrpActivityEntry, SrpActivityItem, SrpBookRecord } from './clusterNotebook';
import { agoText, sinceText } from './srpReads';

const TYPES: Record<string, string> = { cc: "children's class", jyg: 'junior youth group', sc: 'study circle' };
const ROLES: Record<SrpActivityItem['role'], string | null> = { PARTICIPANT: null, FACILITATOR: 'facilitator', CO_FACILITATOR: 'co-facilitator' };

// After polling stopped at its time limit (#368), while the check still waits or runs.
export const srpGaveUpText = "SRP hasn't answered yet. Close this and open it again later to see the answer.";

// Try again after a failed check (#368): only once cluster-notebook's cooldown (retryAfter) has passed, so the tap asks.
export const canRetrySrpCheck = (s: PersonSrpActivities | null, now: Date) =>
  s?.status === 'FAILED' && s.error !== 'NOT_IN_SRP' && (!s.retryAfter || Date.parse(s.retryAfter) <= now.getTime());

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
  if (s.status === 'FAILED') {
    const wait = s.retryAfter ? Math.ceil((Date.parse(s.retryAfter) - now.getTime()) / 60_000) : 0;
    return wait > 0 ? `Couldn't check SRP. You can try again in ${wait} min.` : "Couldn't check SRP.";
  }
  return s.checkedAt ? `Checked in SRP ${agoText(s.checkedAt, now)}` : 'Checked in SRP';
}

const month = (date: string) => date.slice(0, 7);

// SRP has lately returned some items with no start date (owner, 2026-12-12: unclear if a bug or a feature; SRP also leaves
// it out for an item not started yet). Whenever it is missing, the line says so rather than leaving it out silently, and a
// completed one most of all (coordinator, 2026-12-12).
const NO_DATE = NO_START_DATE;

function itemLine(e: SrpActivityEntry, where: string, i: SrpActivityItem): string {
  const when = i.completed ? (i.completedDate ? `completed ${month(i.completedDate)}` : 'completed')
    : i.startDate ? `started ${month(i.startDate)}` : null;
  const undated = !i.startDate ? NO_DATE : null;
  return [i.title, TYPES[e.type] ?? e.type, where, ROLES[i.role], when, undated].filter(Boolean).join(', ');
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

// Books and Courses records (#363) name their type in srp-client's words.
const BOOK_TYPES: Record<string, string> = { children_class: "children's class", junior_youth_group: 'junior youth group', study_circle: 'study circle' };

export type BookView = { key: string; line: string; title: string | null };

// One Books and Courses record: "Book 1, study circle, facilitator, completed 2021-05", with SRP's long title under it
// when it says more than the short name.
export function bookView(b: { activityType: string; studyItem: string; title: string | null; role: string; completedDate: string | null },
  completed: boolean | null, n: number): BookView {
  const when = completed === false ? 'not completed' : b.completedDate ? `completed ${month(b.completedDate)}` : completed ? 'completed' : null;
  return {
    key: `${b.activityType}:${b.studyItem}:${b.role}:${n}`,
    line: [b.studyItem, BOOK_TYPES[b.activityType] ?? b.activityType, b.role === 'facilitator' ? 'facilitator' : null, when].filter(Boolean).join(', '),
    title: b.title && b.title !== b.studyItem ? b.title : null,
  };
}

// The person's own records: those an activity keeps (linked) are already shown under that activity.
export const srpBookLines = (books: SrpBookRecord[]) => books.filter(b => !b.linked).map((b, n) => bookView(b, b.completed, n));

// When a finished check shows nothing: how many entries and Books and Courses records SRP gave.
export const srpEmptyText = (entries: number, books = 0) =>
  entries || books ? 'SRP lists nothing beyond the activities above.' : 'SRP lists no activities for them.';
