// A change shown straight away (owner 2026-12-03: no "Sending to SRP" banner or other mark, #270). The page draws each
// change cluster-notebook holds as waiting for SRP onto the activity, from the change's own record (#274), so it shows
// after a reload too; once SRP has it, the re-read stands, and a refused or failed change no longer applies.
import type { Activity, ActivityChange, ActivityRole, ActivityStudyItem, Roster, RosterPerson } from './clusterNotebook/activities';
import { formatDate } from './people';
import type { ActivityChangeBody } from '@kalantar-bahai/activity-ui';

// A change as the page sent it, without where it was sent (Omit taken over each kind of change in turn).
type Sent = Extract<ActivityChangeBody, { action: 'add' | 'remove' | 'complete' | 'suspend' | 'correct' }>;
type Change = Sent extends infer C ? (C extends Sent ? Omit<C, 'nucleus' | 'activityId'> : never) : never;
// A correction drawn from the server may also take someone off the item (completed null).
type Drawn = Exclude<Change, { action: 'correct' }> | (Omit<Extract<Change, { action: 'correct' }>, 'completed'> & { completed: boolean | null });

const person = (id: string, name: string, extra: Partial<RosterPerson> = {}): RosterPerson => {
  const [firstName, ...rest] = name.trim().split(/\s+/);
  return { individualId: id, firstName: firstName || null, familyName: rest.join(' ') || null, coFacilitator: null, completed: null, current: true, ...extra };
};
const withPerson = (r: Roster, p: RosterPerson): Roster =>
  r.people.some(x => x.individualId === p.individualId) ? r : { ...r, people: [...r.people, p], total: r.total + 1 };
const without = (r: Roster, keep: (p: RosterPerson) => boolean): Roster => {
  const people = r.people.filter(keep);
  return { ...r, people, total: r.total - (r.people.length - people.length) };
};
const rosterKey = (role: ActivityRole) => (role === 'FACILITATOR' ? 'facilitators' : 'participants');

// The current item, completed: its marks (people SRP holds only by name and people the user can't see keep SRP's
// default, completed), and how many completed.
function completedItem(item: ActivityStudyItem, endDate: string, marks: Map<string, boolean>): ActivityStudyItem {
  const people = item.participants.people.map(p => ({ ...p, completed: p.individualId === null ? true : (marks.get(p.individualId) ?? true) }));
  const completedCount = people.filter(p => p.completed).length + item.participants.others;
  return { ...item, endDate, completed: true, completedCount, participants: { ...item.participants, people } };
}

// extra: what the drawn entry carries besides its name (a waiting add's canRemove, #635).
export function applyChange(a: Activity, c: Drawn, name = '', extra: Partial<RosterPerson> = {}): Activity {
  switch (c.action) {
    case 'add': {
      const key = rosterKey(c.role);
      return { ...a, [key]: withPerson(a[key], person(c.individualId, name, extra)) };
    }
    case 'remove': {
      const key = rosterKey(c.role);
      return { ...a, [key]: without(a[key], p => p.individualId !== c.individualId) };
    }
    case 'suspend': {
      const done = a.currentStudyItem ? [completedItem(a.currentStudyItem, c.endDate, new Map(a.currentStudyItem.participants.people.flatMap(p => (p.individualId ? [[p.individualId, false]] : []))))] : [];
      // Suspending marks no one it can name as completed.
      if (done[0]) done[0] = { ...done[0], completedCount: 0, participants: { ...done[0].participants, people: done[0].participants.people.map(p => ({ ...p, completed: false })) } };
      return { ...a, completed: true, endDate: c.endDate, currentStudyItem: null, completedStudyItems: [...done, ...a.completedStudyItems] };
    }
    case 'complete': {
      const marks = new Map(c.marks.map(m => [m.individualId, m.completed]));
      const done = a.currentStudyItem ? [completedItem(a.currentStudyItem, c.endDate, marks)] : [];
      const history = [...done, ...a.completedStudyItems];
      if (!c.next) return { ...a, completed: true, endDate: c.endDate, currentStudyItem: null, completedStudyItems: history };
      // Who continues: those ticked, plus people SRP holds only by name and people the user can't see (they always do).
      const continuing = new Set(c.next.continuing);
      const keep = (p: RosterPerson) => p.individualId === null || continuing.has(p.individualId);
      const participants = without(a.participants, keep);
      const facilitators = without(a.facilitators, keep);
      const next: ActivityStudyItem = {
        name: c.next.studyItem, shortName: null, title: null, startDate: c.next.startDate, endDate: null, completed: false, completedCount: 0,
        facilitators, participants,
      };
      return { ...a, participants, facilitators, currentStudyItem: next, completedStudyItems: history };
    }
    case 'correct': {
      const at = a.completedStudyItems.findIndex(i => i.name === c.studyItem && i.startDate === c.itemStartDate);
      if (at < 0) return a;
      const item = a.completedStudyItems[at];
      const on = item.participants.people.some(p => p.individualId === c.individualId);
      const completed = c.completed;
      const participants = completed === null
        ? without(item.participants, p => p.individualId !== c.individualId)
        : on
          ? { ...item.participants, people: item.participants.people.map(p => (p.individualId === c.individualId ? { ...p, completed } : p)) }
          : withPerson(item.participants, person(c.individualId, name, { completed }));
      const items = [...a.completedStudyItems];
      items[at] = { ...item, participants };
      return { ...a, completedStudyItems: items };
    }
  }
}

// A waiting change from cluster-notebook, as the change it asks for, with the name of who it adds; null for kinds not
// drawn on an activity (CREATE, LINK) or a record missing what it needs.
function asDrawn(c: ActivityChange): { change: Drawn; name: string } | null {
  const first = c.people[0];
  switch (c.kind) {
    case 'ADD_PERSON':
    case 'REMOVE_PERSON':
      if (!first?.individualId || !first.role) return null;
      return { change: { action: c.kind === 'ADD_PERSON' ? 'add' : 'remove', individualId: first.individualId, role: first.role }, name: first.name ?? '' };
    case 'COMPLETE': {
      if (!c.endDate) return null;
      const marks = c.people.flatMap(p => (p.individualId && p.completed !== null ? [{ individualId: p.individualId, completed: p.completed }] : []));
      const next = c.next?.name && c.next.startDate
        ? { studyItem: c.next.name, startDate: c.next.startDate, continuing: c.people.flatMap(p => (p.individualId && p.continues ? [p.individualId] : [])) }
        : null;
      return { change: { action: 'complete', endDate: c.endDate, marks, addedBefore: [], next }, name: '' };
    }
    case 'SUSPEND':
      return c.endDate ? { change: { action: 'suspend', endDate: c.endDate }, name: '' } : null;
    case 'CORRECT':
      if (!c.item?.name || !c.item.startDate || !first?.individualId) return null;
      return { change: { action: 'correct', studyItem: c.item.name, itemStartDate: c.item.startDate, individualId: first.individualId, completed: first.completed }, name: first.name ?? '' };
    default:
      return null;
  }
}

// The activity as shown: what the server says, with each change still waiting for SRP drawn on it, oldest first.
export function shownActivity(a: Activity): Activity {
  return a.pendingChanges
    .filter(c => c.status === 'PENDING' || c.status === 'SENDING')
    .sort((x, y) => x.requestedAt.localeCompare(y.requestedAt))
    .reduce((shown, c) => {
      const d = asDrawn(c);
      // A waiting add can be taken back (cancelled) only while PENDING; once SENDING, its "−" waits for the re-read (#635).
      return d ? applyChange(shown, d.change, d.name, c.kind === 'ADD_PERSON' ? { canRemove: c.status === 'PENDING' } : {}) : shown;
    }, a);
}

// The waiting add of this person in this role that can still be cancelled (PENDING, not yet sent), or null (#635).
// Confirmed with cluster-notebook 2026-12-29: cancelActivityChange needs only the right to make the change, not canRemove;
// once sending it is refused (ALREADY_SENDING), and a remove is refused (NOT_ON_ITEM) until the add is done.
export function cancellableAdd(a: Activity, individualId: string, role: ActivityRole): string | null {
  const c = a.pendingChanges.find(x => x.kind === 'ADD_PERSON' && x.status === 'PENDING'
    && x.people[0]?.individualId === individualId && x.people[0]?.role === role);
  return c?.id ?? null;
}

// A new activity waiting for SRP, as its list line: what it studies, since when, how many take part, the teachers.
export function pendingCreateLine(c: ActivityChange): string {
  const kids = c.people.filter(p => p.role === 'PARTICIPANT').length;
  const teachers = c.people.filter(p => p.role === 'FACILITATOR').map(p => (p.name ?? '').split(' ')[0]).filter(Boolean).join(', ');
  return [c.item?.name, c.startDate ? `since ${formatDate(c.startDate)}` : null, kids === 1 ? '1 participant' : `${kids} participants`, teachers || null]
    .filter(Boolean).join(' · ');
}
