// What the activity pages show (#257, activity details step 1, read only): the list of a nucleus's children's
// classes, junior youth groups or study circles, and one activity's page.
import type { Activity, ActivityStudyItem, ActivityTypeCode, Roster, RosterPerson } from './clusterNotebook/activities';
import { hiddenText } from './households';
import { formatDate } from './people';

// `code` is cluster-notebook's activityType, also used in the page address (?activities=cc).
export const ACTIVITY_TYPES: { code: ActivityTypeCode; plural: string; singular: string }[] = [
  { code: 'cc', plural: "Children's Classes", singular: "Children's class" },
  { code: 'jyg', plural: 'Junior Youth Groups', singular: 'Junior youth group' },
  { code: 'sc', plural: 'Study Circles', singular: 'Study circle' },
];

export function activityTypeFromParam(param: string | null): (typeof ACTIVITY_TYPES)[number] | null {
  return ACTIVITY_TYPES.find(t => t.code === param) ?? null;
}

// What an activity's facilitators are called (owner, Q279): a study circle's tutors, a children's class's teachers, a
// junior youth group's animators.
export type FacilitatorWords = { one: string; a: string; many: string; Many: string; doing: string };
const FACILITATOR_WORDS: Record<ActivityTypeCode, FacilitatorWords> = {
  sc: { one: 'tutor', a: 'a tutor', many: 'tutors', Many: 'Tutors', doing: 'tutoring' },
  cc: { one: 'teacher', a: 'a teacher', many: 'teachers', Many: 'Teachers', doing: 'teaching' },
  jyg: { one: 'animator', a: 'an animator', many: 'animators', Many: 'Animators', doing: 'animating' },
};
export function facilitatorWords(code: ActivityTypeCode | null | undefined): FacilitatorWords {
  return FACILITATOR_WORDS[code ?? 'cc'] ?? FACILITATOR_WORDS.cc;
}

// What its participants are called on the complete steps: a study circle's participants, a junior youth group's junior
// youth, a children's class's children (coordinator 2026-12-24, with Q279).
export type ParticipantWords = { a: string; many: string; Many: string };
const PARTICIPANT_WORDS: Record<ActivityTypeCode, ParticipantWords> = {
  sc: { a: 'a participant', many: 'participants', Many: 'Participants' },
  jyg: { a: 'a junior youth', many: 'junior youth', Many: 'Junior youth' },
  cc: { a: 'a child', many: 'children', Many: 'Children' },
};
export function participantWords(code: ActivityTypeCode | null | undefined): ParticipantWords {
  return PARTICIPANT_WORDS[code ?? 'cc'] ?? PARTICIPANT_WORDS.cc;
}

export function personName(p: Pick<RosterPerson, 'firstName' | 'familyName'> & Partial<RosterPerson>): string {
  return [p.firstName, p.familyName].map(s => (s ?? '').trim()).filter(Boolean).join(' ');
}

// The lines under the named people: who else there is.
export function othersLines(r: Roster): string[] {
  const lines: string[] = [];
  const hidden = hiddenText(r.others);
  if (hidden) lines.push(hidden);
  if (r.outsideRegion > 0) lines.push(`and ${r.outsideRegion} outside the region`);
  return lines;
}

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
