import type { AdminPerson, MergeKeeperRecords, MergeRegistration, MergeBook, MergeActivity, MergeActivityEntry, MergeByHandItem, MergeOutOfReachActivity, MergePreview, SrpActivityEntry, SrpActivityItem, MergeActivityOutcome, MergeField, MergeHousehold, MergeLocalData, PersonMerge } from './clusterNotebook';
import { diffForm, toForm, validateForm, type DevotionalHost, type FormErrors, type PersonDetailsPatch, type PersonForm, type Sex } from './personEdit';
import { localToday } from '@kalantar-bahai/activity-ui';
import { agoText } from './srpReads';
import { bookView, srpActivityEntries, type BookView } from './srpActivities';

// What the merge preview (Q134, /admin/merge) shows, in plain words. Browser-safe: types only from the client.

const FIELD_LABELS: Record<string, string> = {
  firstName: 'First name', familyName: 'Family name', sex: 'Sex', birthdate: 'Birthdate', address: 'Address',
  phones: 'Phones', emails: 'Emails', devotionalHost: 'Devotional host',
  registration: 'Registration', bahaiId: "Bahá'í ID",
};
// The records only a merge sets (#379, Q158): Keep or Remove, never typed.
const RECORDS = new Set(['registration', 'bahaiId']);
export const fieldLabel = (field: string) => FIELD_LABELS[field] ?? field;

const ENUM_TEXT: Record<string, Record<string, string>> = {
  sex: { FEMALE: 'Female', MALE: 'Male' },
  devotionalHost: { HOST: 'Host', CO_HOST: 'Co-host' },
};

// A value as personDetails holds it. Not recorded (null, '' or an empty list) is a dash: never a made-up value.
export function mergeValueText(field: string, value: unknown, today: string = localToday(new Date())): string {
  if (field === 'registration') {
    const r = value as MergeRegistration | null;
    return !r?.registered ? 'Not registered' : r.date ? `Registered ${r.date}` : 'Registered, no date';
  }
  if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) return '—';
  if (Array.isArray(value)) return value.map(String).join('\n');
  if (field === 'birthdate' && typeof value === 'object') {
    const { date, estimated } = value as { date?: string | null; estimated?: boolean | null };
    if (!date) return '—';
    // An estimated birthdate is shown as the age it works out to (owner, 2026-12-12: ages, not birth years).
    return estimated ? `about ${Number(today.slice(0, 4)) - Number(date.slice(0, 4))} (estimated age)` : date;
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

// KEEP: their own value; REMOVE: the other person's; BOTH: phones or emails from both; EDIT: typed here (owner,
// 2026-12-06: "the user should be able to edit the final fields"), e.g. a third address when both are wrong.
export type MergeChoice = 'KEEP' | 'REMOVE' | 'BOTH' | 'EDIT';
// A typed value per field, as text: phones and emails one per line; a birthdate as YYYY-MM-DD or an estimated age
// (up to three digits); devotionalHost '', HOST or CO_HOST; sex FEMALE or MALE.
export type MergeEdits = Record<string, string>;
const notRecorded = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
// cluster-notebook can't clear these, so a missing value can't be taken.
const NO_CLEAR = new Set(['firstName', 'sex', 'birthdate']);
const LISTS = new Set(['phones', 'emails']);

// Whether the two people's values differ. The preview lists every basic detail; one without the flag differs.
export const differs = (f: MergeField) => f.differs !== false;

// A detail that is the same for both can still be typed anew (a shared wrong address).
export function choicesFor(f: MergeField): MergeChoice[] {
  if (RECORDS.has(f.field)) return differs(f) ? ['KEEP', 'REMOVE'] : ['KEEP'];
  if (!Object.hasOwn(FIELD_LABELS, f.field)) return ['KEEP'];
  const out: MergeChoice[] = ['KEEP'];
  if (differs(f)) {
    if (!(NO_CLEAR.has(f.field) && notRecorded(f.removeValue))) out.push('REMOVE');
    if (LISTS.has(f.field) && !notRecorded(f.keepValue) && !notRecorded(f.removeValue)) out.push('BOTH');
  }
  out.push('EDIT');
  return out;
}

// The suggested side, when it can be chosen.
export function defaultChoices(fields: MergeField[]): Record<string, MergeChoice> {
  return Object.fromEntries(fields.map(f => [f.field, choicesFor(f).includes(f.suggested) ? f.suggested : 'KEEP']));
}

type Birth = { date: string; estimated: boolean } | null;
// As typed in the box: a birthdate as YYYY-MM-DD, an estimated one as the age it works out to (this year minus its year,
// so the same year comes back and is never shifted).
const birthText = (b: Birth, today: string) =>
  (b?.date ? (b.estimated ? String(Number(today.slice(0, 4)) - Number(b.date.slice(0, 4))) : b.date) : '');
const listOf = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);

// The value a choice gives, as personDetails holds it.
function chosenValue(f: MergeField, choice: MergeChoice): unknown {
  if (choice === 'REMOVE') return f.removeValue;
  if (choice === 'BOTH') return [...listOf(f.keepValue), ...listOf(f.removeValue)];
  return f.keepValue;
}

// What the typed box starts with when Edit is picked: the value chosen so far.
export function editStart(f: MergeField, choice: MergeChoice, today: string = localToday(new Date())): string {
  const v = chosenValue(f, choice);
  if (LISTS.has(f.field)) return listOf(v).join('\n');
  if (f.field === 'birthdate') return birthText(v as Birth, today);
  return v == null ? '' : String(v);
}

// The person kept's details as the person edit form holds them (only the fields shown are known; the rest stay empty
// on both sides, so they are never sent).
function formFrom(fields: MergeField[], value: (f: MergeField) => unknown, today: string): PersonForm {
  const get = (name: string) => { const f = fields.find(x => x.field === name); return f ? value(f) : null; };
  const birth = get('birthdate');
  const form = toForm({
    firstName: (get('firstName') as string | null) ?? null, familyName: (get('familyName') as string | null) ?? null,
    sex: (get('sex') as Sex | null) ?? null, birthdate: null, birthdateIsEstimated: null,
    address: (get('address') as string | null) ?? null, phones: listOf(get('phones')), emails: listOf(get('emails')),
    devotionalHost: (get('devotionalHost') as DevotionalHost) ?? null,
  }, today);
  // A birthdate typed or chosen: up to three digits is an estimated age, anything else a birthdate (checked by
  // validateForm). No estimated birth year (owner, 2026-12-12).
  const text = typeof birth === 'string' ? birth.trim() : birthText(birth as Birth, today);
  if (/^\d{1,3}$/.test(text)) { form.ageMode = 'age'; form.estAge = text; }
  else if (text) { form.ageMode = 'birthdate'; form.birthdate = text; }
  return form;
}

function forms(fields: MergeField[], choices: Record<string, MergeChoice>, edits: MergeEdits, today: string) {
  const before = formFrom(fields, f => f.keepValue, today);
  const after = formFrom(fields, f => {
    const choice = choices[f.field] ?? 'KEEP';
    if (!choicesFor(f).includes(choice)) return f.keepValue;
    if (choice !== 'EDIT') return chosenValue(f, choice);
    const typed = edits[f.field] ?? editStart(f, 'KEEP', today);
    if (LISTS.has(f.field)) return typed.split('\n');
    if (f.field === 'devotionalHost' || f.field === 'sex') return typed || null;
    return typed;
  }, today);
  return { before, after };
}

// The keeper patch for startMerge, worked out as the person edit form works out a save; null when nothing changes.
export function keeperPatch(fields: MergeField[], choices: Record<string, MergeChoice>, edits: MergeEdits, today = localToday(new Date())): PersonDetailsPatch | null {
  const { before, after } = forms(fields, choices, edits, today);
  const patch = diffForm(before, after, today);
  return Object.keys(patch).length ? patch : null;
}

// The registration and Bahá'í ID for startMerge: the person removed's value where it was chosen (null clears the
// keeper's); null when the person kept keeps both.
export function keeperRecords(records: MergeField[], choices: Record<string, MergeChoice>): MergeKeeperRecords | null {
  const out: MergeKeeperRecords = {};
  for (const f of records) {
    if (choices[f.field] !== 'REMOVE' || !choicesFor(f).includes('REMOVE')) continue;
    if (f.field === 'registration') out.registration = (f.removeValue as MergeRegistration | null) ?? null;
    else if (f.field === 'bahaiId') out.bahaiId = (f.removeValue as string | null) ?? null;
  }
  return Object.keys(out).length ? out : null;
}

const ERROR_TO_FIELD: Partial<Record<keyof FormErrors, string>> = {
  firstName: 'firstName', sex: 'sex', birthdate: 'birthdate', estAge: 'birthdate', address: 'address',
};
// The person edit form's checks on the result, by merge field, for the fields shown only. inSrp: the person kept's.
export function mergeErrors(fields: MergeField[], choices: Record<string, MergeChoice>, edits: MergeEdits, opts: { inSrp: boolean; today: string }): Record<string, string> {
  const { before, after } = forms(fields, choices, edits, opts.today);
  const shown = new Set(fields.map(f => f.field));
  const out: Record<string, string> = {};
  for (const [key, message] of Object.entries(validateForm(after, before, opts))) {
    const field = ERROR_TO_FIELD[key as keyof FormErrors];
    if (field && shown.has(field) && message && !out[field]) out[field] = message;
  }
  return out;
}

// ---- A started merge ----

const STATUS: Record<PersonMerge['status'], (m: PersonMerge) => string> = {
  PENDING: () => 'Waiting to start.',
  RUNNING: () => 'Merging…',
  WAITING: () => 'Waiting for the things to do by hand in SRP.',
  DONE: m => `Done: ${m.removeName} has been merged into ${m.keepName}.`,
  FAILED: () => 'Stopped. Nothing was changed in SRP.',
  PARTLY_DONE: () => 'Stopped part-way: SRP has been partly changed.',
  ABANDONED: () => 'Stopped by hand.',
};
export function mergeStatusText(m: PersonMerge): string {
  // cluster-notebook 2026-12-06: a step SRP isn't switched on for yet (e.g. roster moves) holds the merge here.
  const base = m.code === 'SRP_CANNOT_TAKE_YET' && mergeOpen(m) ? "Waiting: SRP can't take the next step yet."
    : m.code === 'WAITING_FOR_SRP' && mergeOpen(m) ? 'Checking with SRP…'
    : STATUS[m.status]?.(m) ?? m.status;
  return m.message?.trim() ? `${base} ${m.message.trim()}` : base;
}
export const mergeOpen = (m: PersonMerge) => m.status === 'PENDING' || m.status === 'RUNNING' || m.status === 'WAITING';

const STEPS: Record<string, string> = {
  // Confirmed with cluster-notebook 2026-12-11 (their #408): first, when the person removed is archived in SRP (only once
  // archiving in SRP is on, their #404); planned by the worker after startMerge, so it never shows in the preview.
  UNARCHIVE: 'Unarchive the person removed, in SRP and here',
  KEEPER_DETAILS: 'Update the details of the person kept',
  ROSTER_MOVE: 'Move an activity entry',
  HOUSEHOLD: 'Take the person removed out of their household',
  BY_HAND: 'Wait for the things to do by hand in SRP',
  SRP_DELETE: 'Delete the person removed in SRP',
  LOCAL_MOVE: 'Move the rest here and delete the person removed',
  KEEPER_RECORDS: "Set the registration and Bahá'í ID of the person kept in SRP",
};
export const stepText = (kind: string) => STEPS[kind] ?? kind;

// cluster-notebook: abandonMerge refuses RUNNING, DONE and ABANDONED; retryMerge takes FAILED and PARTLY_DONE.
export const canAbandon = (m: PersonMerge) => !['RUNNING', 'DONE', 'ABANDONED'].includes(m.status);
export const canRetry = (m: PersonMerge) => m.status === 'FAILED' || m.status === 'PARTLY_DONE';

// The confirm before Abandon. Abandoning never undoes anything: the keeper's patch was applied at the start.
export function abandonText(m: PersonMerge): string {
  const head = `Stop merging ${m.removeName} into ${m.keepName}?`;
  return m.srpChanged
    ? `${head} SRP has already been partly changed and is left part-way: fix it by hand in SRP. Nothing more is done here.`
    : `${head} Both stay as they are now, and nothing more is done. Details already changed on ${m.keepName} stay.`;
}

// The "Done — check again" button: only while the merge waits for things done by hand in SRP.
export const canRecheck = (m: PersonMerge) => m.status === 'WAITING' && m.code === 'WAITING_FOR_SRP_BY_HAND';

export function checkedText(m: PersonMerge, now: Date): string {
  return m.byHandCheckedAt
    ? `SRP last checked ${agoText(m.byHandCheckedAt, now)} and still found these.`
    : 'SRP has not checked yet. Do the things below in SRP, then press Done — check again.';
}

// cluster-notebook's words, then the activity it is about (none for Books and Courses, registration or SRP's own count).
export function byHandLines(b: MergeByHandItem): string[] {
  return b.activity ? [b.message, entryName(b.activity, b.studyItemTitle)] : [b.message];
}

// ---- Activities the merge can't move (Q150 C) ----

const hasBlocker = (p: MergePreview, code: string) => p.blockers.some(b => b.code === code);
// The removed person's activities haven't been checked in SRP yet (or the check failed). cluster-notebook sends this
// blocker only for someone in SRP; srpActivities is null until the first check.
export const needsSrpCheck = (p: MergePreview) => hasBlocker(p, 'SRP_ACTIVITIES_NOT_CHECKED');
export const srpCheckFailed = (p: MergePreview) => needsSrpCheck(p) && p.srpActivities?.status === 'FAILED';

// Each activity's lines, worded as the person page words SRP's own list (all in localities we don't read).
export function outOfReachLines(list: MergeOutOfReachActivity[]): string[][] {
  const entries: SrpActivityEntry[] = list.map(a => ({
    activityId: null, type: a.type, locality: a.locality, notReadHere: true, notOnOurRoster: false, rostersReadAt: null,
    items: a.items.map(i => ({ ...i, role: i.role as SrpActivityItem['role'] })),
  }));
  return srpActivityEntries(entries, new Set(), new Date()).map(e => e.lines);
}

// Books and Courses records of the person removed (#363): what the merge copies to the person kept, and what is left
// to do by hand in SRP. Wording suggested by cluster-notebook 2026-12-07. null when there are none.
export function booksSummary(books: MergeBook[]): string | null {
  if (!books.length) return null;
  const copied = books.filter(b => b.copied).length;
  const byHand = books.length - copied;
  const parts = [copied ? `${copied} will be copied to the person kept` : null, byHand ? `${byHand} to do by hand` : null];
  return `Books and Courses records: ${parts.filter(Boolean).join('; ')}.`;
}

export const bookLines = (books: MergeBook[]): (BookView & { outcome: string; byHand: boolean })[] => books.map((b, n) => ({
  ...bookView(b, null, n),
  outcome: b.copied ? 'Copied to the person kept' : b.byHandReason?.trim() ? `By hand in SRP: ${b.byHandReason.trim()}` : 'By hand in SRP',
  byHand: !b.copied,
}));

// The Remove side's search with archived people included (#364, cluster-notebook #412): only someone archived in SRP can
// be merged away (UNARCHIVE first); someone archived only here is refused PERSON_ARCHIVED, so they aren't offered.
export const removeCandidates = (people: AdminPerson[]) =>
  people.filter(p => !p.individual.archivedAt || p.individual.archivedIn === 'SRP');

/** The preview's line when the merge would unarchive the person removed in SRP first. */
export const unarchiveFirstNote = (p: MergePreview): string | null =>
  p.unarchivesFirst ? "They'll be unarchived in SRP first, then merged." : null;
