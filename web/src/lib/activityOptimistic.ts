// A change shown straight away (owner 2026-12-03: no "Sending to SRP" banner or other mark, #270). The activity page
// applies what it sent to its copy of the activity while the change waits for SRP; once SRP has it, the re-read stands,
// and a refused or failed change no longer applies, so the page is as it was.
import type { Activity, ActivityRole, ActivityStudyItem, Roster, RosterPerson } from './clusterNotebook/activities';
import type { ActivityChangeBody } from './activityChangeBody';

// A change as the page sent it, without where it was sent (Omit taken over each kind of change in turn).
type Sent = Extract<ActivityChangeBody, { action: 'add' | 'remove' | 'complete' | 'suspend' | 'correct' }>;
type Change = Sent extends infer C ? (C extends Sent ? Omit<C, 'nucleus' | 'activityId'> : never) : never;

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

export function applyChange(a: Activity, c: Change, name = ''): Activity {
  switch (c.action) {
    case 'add': {
      const key = rosterKey(c.role);
      return { ...a, [key]: withPerson(a[key], person(c.individualId, name)) };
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
      const participants = on
        ? { ...item.participants, people: item.participants.people.map(p => (p.individualId === c.individualId ? { ...p, completed: c.completed } : p)) }
        : withPerson(item.participants, person(c.individualId, name, { completed: c.completed }));
      const items = [...a.completedStudyItems];
      items[at] = { ...item, participants };
      return { ...a, completedStudyItems: items };
    }
  }
}

// The activity as shown: what the server says, with each change still waiting for SRP applied in the order sent.
export function shownActivity(a: Activity, applied: Record<string, (a: Activity) => Activity>): Activity {
  const waiting = new Set(a.pendingChanges.filter(c => c.status === 'PENDING' || c.status === 'SENDING').map(c => c.id));
  return Object.entries(applied).reduce((shown, [id, apply]) => (waiting.has(id) ? apply(shown) : shown), a);
}
