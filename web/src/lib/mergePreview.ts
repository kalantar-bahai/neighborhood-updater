import type { MergeActivity, MergeActivityEntry, MergeActivityOutcome, MergeField, MergeHousehold, MergeLocalData, PersonMerge } from './clusterNotebook';
import type { PersonDetailsPatch } from './personEdit';

// What the merge preview (Q134, /admin/merge) shows, in plain words. Browser-safe: types only from the client.

const FIELD_LABELS: Record<string, string> = {
  firstName: 'First name', familyName: 'Family name', sex: 'Sex', birthdate: 'Birthdate', address: 'Address',
  phones: 'Phones', emails: 'Emails', devotionalHost: 'Devotional host',
};
export const fieldLabel = (field: string) => FIELD_LABELS[field] ?? field;

const ENUM_TEXT: Record<string, Record<string, string>> = {
  sex: { FEMALE: 'Female', MALE: 'Male' },
  devotionalHost: { HOST: 'Host', CO_HOST: 'Co-host' },
};

// A value as personDetails holds it. Not recorded (null, '' or an empty list) is a dash: never a made-up value.
export function mergeValueText(field: string, value: unknown): string {
  if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) return '—';
  if (Array.isArray(value)) return value.map(String).join('\n');
  if (field === 'birthdate' && typeof value === 'object') {
    const { date, estimated } = value as { date?: string | null; estimated?: boolean | null };
    if (!date) return '—';
    return estimated ? `about ${date.slice(0, 4)} (estimated)` : date;
  }
  const s = String(value);
  return ENUM_TEXT[field]?.[s] ?? s;
}

// The activity's title ("Book 1, Westbrook" names its current item) for its own roster; for a study item, that item
// and the locality ("Book 2, Westbrook"), since the title may name a different item.
export function entryName(activity: MergeActivity, studyItemTitle: string | null): string {
  return studyItemTitle ? `${studyItemTitle}, ${activity.localityName ?? activity.placeName}` : activity.title;
}

// "Book 2, Westbrook — co-facilitator, completed". studyItemTitle is null for the activity's own roster.
export function activityEntryText(e: MergeActivityEntry): string {
  const name = entryName(e.activity, e.studyItemTitle);
  const role = e.role === 'FACILITATOR' ? (e.coFacilitator ? 'co-facilitator' : 'facilitator') : e.role === 'PARTICIPANT' ? 'participant' : null;
  const parts = [role, e.completed ? 'completed' : null].filter(Boolean);
  return parts.length ? `${name} — ${parts.join(', ')}` : name;
}

const OUTCOMES: Record<MergeActivityOutcome, string> = {
  MOVE: 'Moves to the person kept',
  KEEPER_ALREADY_THERE: 'The person kept is already there; this entry is removed',
  BY_HAND: 'Fix by hand in SRP',
};
export const outcomeText = (o: MergeActivityOutcome) => OUTCOMES[o] ?? o;

const HOUSEHOLD: Record<MergeHousehold['outcome'], string> = {
  NONE: 'The person removed is in no household.',
  REMOVE_LEAVES: 'The person removed leaves their household.',
  REMOVE_HOUSEHOLD_ENDS: 'The person removed leaves their household, which then ends.',
  SAME_HOUSEHOLD: 'Both are in the same household; the person kept stays in it.',
};
// cluster-notebook's message when it gives one; the person kept always keeps their own household.
export const householdText = (h: MergeHousehold) => h.message?.trim() || HOUSEHOLD[h.outcome] || h.outcome;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// What moves to the person kept, one line per kind there is.
export function localDataLines(d: MergeLocalData): string[] {
  const lines: string[] = [];
  if (d.roles) lines.push(count(d.roles, 'role', 'roles'));
  if (d.hides) lines.push(count(d.hides, 'hide', 'hides'));
  if (d.cautions) lines.push(count(d.cautions, 'caution', 'cautions'));
  if (d.contacts) lines.push(count(d.contacts, 'contact', 'contacts'));
  if (d.linkedContacts) lines.push(count(d.linkedContacts, "link as someone's contact", "links as someone's contact"));
  if (d.items) {
    const both = d.itemsBothHave ? ` (${d.itemsBothHave} both have: the value of the person kept stays)` : '';
    lines.push(count(d.items, 'item', 'items') + both);
  }
  if (d.spaceRecords) lines.push(count(d.spaceRecords, 'participation record', 'participation records'));
  if (d.login) lines.push('Their login');
  return lines.length ? lines : ['Nothing else moves.'];
}

// ---- Step 2: which value the person kept ends up with, per differing detail ----

// KEEP: their own value; REMOVE: the other person's; BOTH: phones or emails from both.
export type MergeChoice = 'KEEP' | 'REMOVE' | 'BOTH';
const notRecorded = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
// cluster-notebook can't clear these, so a missing value can't be taken.
const NO_CLEAR = new Set(['firstName', 'sex', 'birthdate']);
const LISTS = new Set(['phones', 'emails']);

export function choicesFor(f: MergeField): MergeChoice[] {
  if (!Object.hasOwn(FIELD_LABELS, f.field)) return ['KEEP'];
  const out: MergeChoice[] = ['KEEP'];
  if (!(NO_CLEAR.has(f.field) && notRecorded(f.removeValue))) out.push('REMOVE');
  if (LISTS.has(f.field) && !notRecorded(f.keepValue) && !notRecorded(f.removeValue)) out.push('BOTH');
  return out;
}

// The suggested side, when it can be chosen.
export function defaultChoices(fields: MergeField[]): Record<string, MergeChoice> {
  return Object.fromEntries(fields.map(f => [f.field, choicesFor(f).includes(f.suggested) ? f.suggested : 'KEEP']));
}

// The keeper patch for startMerge, as the edit form would send it; null when the person kept keeps everything.
export function keeperPatch(fields: MergeField[], choices: Record<string, MergeChoice>): PersonDetailsPatch | null {
  const patch: Record<string, unknown> = {};
  for (const f of fields) {
    const choice = choices[f.field] ?? 'KEEP';
    if (choice === 'KEEP' || !choicesFor(f).includes(choice)) continue;
    if (choice === 'BOTH') {
      patch[f.field] = [...(f.keepValue as string[]), ...(f.removeValue as string[])];
    } else if (f.field === 'birthdate') {
      const { date, estimated } = f.removeValue as { date: string; estimated: boolean };
      if (estimated) patch.estimatedBirthYear = Number(date.slice(0, 4));
      else patch.birthdate = date;
    } else if (LISTS.has(f.field)) {
      patch[f.field] = (f.removeValue as string[] | null) ?? [];
    } else {
      patch[f.field] = notRecorded(f.removeValue) ? null : f.removeValue;
    }
  }
  return Object.keys(patch).length ? (patch as PersonDetailsPatch) : null;
}

// ---- A started merge ----

const STATUS: Record<PersonMerge['status'], (m: PersonMerge) => string> = {
  PENDING: () => 'Waiting to start.',
  RUNNING: () => 'Merging…',
  WAITING: () => 'Waiting for the things to do by hand in SRP.',
  DONE: m => `Done: ${m.removeName} has been merged into ${m.keepName}.`,
  FAILED: () => 'Stopped. Nothing was changed in SRP.',
  PARTLY_DONE: () => 'Stopped part-way: SRP has been partly changed.',
  ABANDONED: () => 'Abandoned.',
};
export function mergeStatusText(m: PersonMerge): string {
  const base = STATUS[m.status]?.(m) ?? m.status;
  return m.message?.trim() ? `${base} ${m.message.trim()}` : base;
}
export const mergeOpen = (m: PersonMerge) => m.status === 'PENDING' || m.status === 'RUNNING' || m.status === 'WAITING';

const STEPS: Record<string, string> = {
  KEEPER_DETAILS: 'Update the details of the person kept',
  ROSTER_MOVE: 'Move an activity entry',
  HOUSEHOLD: 'Take the person removed out of their household',
  BY_HAND: 'Wait for the things to do by hand in SRP',
  SRP_DELETE: 'Delete the person removed in SRP',
  LOCAL_MOVE: 'Move the rest here and delete the person removed',
};
export const stepText = (kind: string) => STEPS[kind] ?? kind;
