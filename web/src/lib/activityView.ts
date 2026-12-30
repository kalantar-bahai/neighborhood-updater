// What the activity pages show (#257, activity details step 1, read only): the list of a nucleus's children's
// classes, junior youth groups or study circles, and one activity's page.
import type { Activity, ActivityRole, ActivityStudyItem, Roster, RosterPerson } from './clusterNotebook/activities';
import { formatDate } from './people';
import { allowedActions, cancellableAdd, editActions, ENDED_REMOVE_CONFIRM, personName } from '@kalantar-bahai/activity-ui';

export function teacherNames(r: { people: Pick<RosterPerson, 'firstName' | 'familyName'>[] }): string {
  return r.people.map(p => (p.firstName ?? '').trim() || personName(p)).filter(Boolean).join(', ');
}

export function participantsHeading(a: Activity): string {
  const n = a.participants.total;
  return a.srpParticipants != null && a.srpParticipants !== n ? `Participants (${n}; SRP has ${a.srpParticipants})` : `Participants (${n})`;
}

// A grade, text or book. Confirmed with cluster-notebook 2026-12-03: `name` is what people recognise ("Book 1"),
// `title` the long name ("Reflections on the Life of the Spirit", often the same as name), `shortName` SRP's code.
export function itemLabel(item: ActivityStudyItem): string {
  const name = item.name?.trim(), title = item.title?.trim();
  if (name && title && title !== name) return `${name} · ${title}`;
  return name || title || item.shortName?.trim() || '';
}

// One line on the list page: title · since <current item start> · N participants · teachers' first names.
export type SummaryActivity = Pick<Activity, 'title'> & {
  currentStudyItem: Pick<ActivityStudyItem, 'startDate'> | null; participants: Pick<Roster, 'total'>;
  facilitators: { people: Pick<RosterPerson, 'firstName' | 'familyName'>[] };
};
export function summaryLine(a: SummaryActivity): string {
  const n = a.participants.total;
  const parts = [a.title];
  if (a.currentStudyItem?.startDate) parts.push(`since ${formatDate(a.currentStudyItem.startDate)}`);
  parts.push(n === 1 ? '1 participant' : `${n} participants`);
  const teachers = teacherNames(a.facilitators);
  if (teachers) parts.push(teachers);
  return parts.join(' · ');
}

// A study circle keeps no history, so it shows only its book.
export function studyingText(a: Activity): string | null {
  const item = a.currentStudyItem;
  if (!item || !itemLabel(item)) return null;
  if (a.activityType === 'sc') return `Studying ${itemLabel(item)}`;
  return item.startDate ? `Now studying ${itemLabel(item)} since ${formatDate(item.startDate)}` : `Now studying ${itemLabel(item)}`;
}

// "Sep 8, 2025 – Jun 30, 2026", or one end when only one is known.
export function dateRange(start: string | null, end: string | null): string {
  if (start && end) return `${formatDate(start)} – ${formatDate(end)}`;
  if (start) return `from ${formatDate(start)}`;
  return end ? `until ${formatDate(end)}` : '';
}

// Running and completed apart, each in the order given (cluster-notebook's: newest start first).
export function splitRunning<T extends Activity>(list: T[]): { running: T[]; completed: T[] } {
  return { running: list.filter(a => !a.completed), completed: list.filter(a => a.completed) };
}

// On a parent or Area page: one group per neighbourhood, in `order` (the page's own first, then its children), with
// any other neighbourhood after them. Neighbourhoods with no activity are left out.
export function groupByNucleus<T extends Activity>(list: T[], order: { id: string; name: string }[]): { nucleusId: string; name: string; running: T[]; completed: T[] }[] {
  const groups = [...order];
  for (const a of list) if (a.nucleusId && !groups.some(g => g.id === a.nucleusId)) groups.push({ id: a.nucleusId, name: a.placeName });
  return groups
    .map(g => ({ nucleusId: g.id, name: g.name, ...splitRunning(list.filter(a => a.nucleusId === g.id)) }))
    .filter(g => g.running.length + g.completed.length > 0);
}

// #637: the Danger Zone shows when cluster-notebook says this caller may delete the activity (canDelete: an
// Administrator, or a CSO whose area holds it), and not while its delete waits for SRP.
export function deleteOffered(a: Pick<Activity, 'canDelete' | 'pendingChanges'>): boolean {
  return a.canDelete && !a.pendingChanges.some(c => c.kind === 'DELETE' && (c.status === 'PENDING' || c.status === 'SENDING'));
}

// What the activity page offers (#647), from cluster-notebook's changeKinds only: an open activity's roster changes
// (allowedActions), or a finished one's (editActions, cn #767); its dates; Current where canMarkCurrent; and on each
// completed item, the parts of Correct cluster-notebook gives (null: no Correct).
export function pageEdits(a: Activity): {
  add: 'open' | 'ended' | null; remove: 'open' | 'ended' | null; current: boolean; dates: boolean;
  item: { correct: boolean; itemDates: boolean; itemFacilitator: boolean } | null;
} {
  const open = allowedActions(a);
  const ended = editActions(a);
  const item = { correct: open.correct, itemDates: ended.itemDates, itemFacilitator: ended.itemFacilitator };
  return {
    add: open.add ? 'open' : ended.endedAdd ? 'ended' : null,
    // A waiting add's "−" cancels it (#635), so the open "−" shows wherever adding does.
    remove: open.remove || open.add ? 'open' : ended.endedRemove ? 'ended' : null,
    current: ended.endedCurrent,
    dates: ended.dates,
    item: item.correct || item.itemDates || item.itemFacilitator ? item : null,
  };
}

// A finished roster's confirm before its "−" (coordinator 2026-12-30), per person: none for someone whose add still
// waits (PENDING), which the "−" cancels at once (#649, activity-ui #75).
export function endedConfirm(a: Pick<Activity, 'pendingChanges'>, role: ActivityRole): (p: Pick<RosterPerson, 'individualId'>) => string | undefined {
  return p => (p.individualId && cancellableAdd(a, p.individualId, role) ? undefined : ENDED_REMOVE_CONFIRM);
}

// #651 (coordinator's review of activity-ui #78): a row's box waits while a change for that person waits for SRP (a
// second change would be refused, e.g. a correction before SRP has a just-added person); only an open add still
// PENDING keeps its box, since unticking cancels it. To move into activity-ui's rosterRows with its next change.
export function boxWaits(a: Pick<Activity, 'pendingChanges'>, individualId: string): boolean {
  return a.pendingChanges.some(c => (c.status === 'PENDING' || c.status === 'SENDING')
    && c.people.some(p => p.individualId === individualId)
    && !(c.kind === 'ADD_PERSON' && c.status === 'PENDING'));
}
