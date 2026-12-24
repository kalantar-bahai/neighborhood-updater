import { HELD_TEXT } from './people';
import { entryInput, sortEntries, type YearEntry, type YearEntryInput } from './itemEntries';
import { AGE_RANGE_ERROR, bornAboutText, yearFromAge } from './estimatedAge';
import { localToday } from '@kalantar-bahai/activity-ui';

// The person edit form (People card, "Edit details"): its values as typed, what a save sends, the checks
// before sending, and the note under each field. Browser-safe: no server imports.

export type Sex = 'FEMALE' | 'MALE';
export type DevotionalHost = 'HOST' | 'CO_HOST' | null;
// How the age is entered: an exact birthdate or an estimated age (owner, 2026-12-12: "People can easily estimate ages.
// Not birth years."). SRP keeps an estimated year, not an age, so an age is sent as this year minus the age (#288), and
// an estimated year on record opens as the age it works out to.
export type AgeMode = 'birthdate' | 'age';
// Confirmed with cluster-notebook 2026-12-02 (stage 3): a person's contacts (usually a child's parents), kept in our
// app only, never sent to SRP. One phone and one email each; a name, phone or email is needed.
export type Relationship = 'MOTHER' | 'FATHER' | 'GUARDIAN' | 'OTHER';
export const RELATIONSHIP_LABELS: Record<Relationship, string> = { MOTHER: 'Mother', FATHER: 'Father', GUARDIAN: 'Guardian', OTHER: 'Other' };
export interface PersonContact { id: string; relationship: Relationship; name: string | null; phone: string | null; email: string | null }
// A row as typed. id null: added in this dialog. relationship '': not chosen yet (a new row). key: React's, never sent.
export interface ContactRow { key: string; id: string | null; relationship: Relationship | ''; name: string; phone: string; email: string }
export interface ContactInput { id: string | null; relationship: Relationship; name: string | null; phone: string | null; email: string | null }
export const CONTACT_NAME_MAX = 80;
export const CONTACT_VALUE_MAX = 200;
let newContacts = 0;
export const emptyContact = (): ContactRow => ({ key: `new-${++newContacts}`, id: null, relationship: '', name: '', phone: '', email: '' });

// The values the form starts from (a subset of PersonDetails).
export interface PersonFormSource {
  firstName: string | null; familyName: string | null; sex: Sex | null;
  // birthdateIsEstimated: null when unknown (a date read from SRP); only true shows the date as a year.
  birthdate: string | null; birthdateIsEstimated: boolean | null;
  address: string | null; phones: string[]; emails: string[]; devotionalHost: DevotionalHost;
  items?: PersonItem[];
  // Absent from SRP's values; empty when the viewer can't edit contacts.
  contacts?: PersonContact[];
}

// Comment items (confirmed with cluster-notebook 2026-12-02, their #177): the items that apply to the person and that
// the viewer may see, in admin order. MARKER: value "true" or null. VALUE: free text. CHOICE: an option key.
// PROGRAMS: option keys in `values`. ENTRIES (cluster-notebook #206): entries by year in `entries`, its options the programs.
export type ItemKind = 'MARKER' | 'VALUE' | 'CHOICE' | 'PROGRAMS' | 'ENTRIES';
export interface PersonItem {
  definitionId: string; name: string; kind: ItemKind; value: string | null; values: string[] | null;
  options: { key: string; label: string }[]; canEdit: boolean;
  // ENTRIES only; null when none are set.
  entries?: YearEntry[] | null;
  // PROGRAMS: checkboxes, or a tag picker where new options can be added (cluster-notebook #211).
  display?: ItemDisplay;
}
export type ItemDisplay = 'CHECKBOXES' | 'TAGS';
// cluster-notebook's cap on an item's value, after trimming (ITEM_VALUE_TOO_LONG).
export const ITEM_VALUE_MAX = 200;
// An editable item as typed: '' for no value (a MARKER is 'true' or '').
// newOptions: labels typed in a tag picker, not yet options.
export interface ItemEntry { kind: ItemKind; value: string; values: string[]; entries?: YearEntry[]; newOptions?: string[] }
// One changed item: `value` for MARKER, VALUE and CHOICE, `values` for PROGRAMS; null clears it. `entries` for ENTRIES: the
// whole list in order, empty clears it. `newOptions` (PROGRAMS shown as TAGS): labels to add as options and choose.
export type ItemValueInput = {
  definitionId: string; value?: string | null; values?: string[] | null; entries?: YearEntryInput[]; newOptions?: string[];
};

export interface PersonForm {
  firstName: string; familyName: string; sex: Sex | '';
  ageMode: AgeMode; birthdate: string; estAge: string;
  address: string; phones: string[]; emails: string[]; devotionalHost: DevotionalHost;
  // Editable items only, keyed by definitionId: a read-only item is shown, never sent.
  items: Record<string, ItemEntry>;
  contacts: ContactRow[];
}

// Absent = unchanged, null = clear. A birthdate or an estimated birth year, never both.
export type PersonDetailsPatch = Partial<{
  firstName: string; familyName: string | null; sex: Sex;
  birthdate: string; estimatedBirthYear: number;
  address: string | null; phones: string[]; emails: string[]; devotionalHost: DevotionalHost;
  items: ItemValueInput[];
  // The whole list in order: with an id a contact is kept, without one added, and one left out removed.
  contacts: ContactInput[];
}>;

export type FormErrors = Partial<Record<Exclude<keyof PersonForm, 'items'>, string>>;

export function toForm(d: PersonFormSource, today: string = localToday(new Date())): PersonForm {
  const estimated = d.birthdate !== null && d.birthdateIsEstimated === true;
  return {
    firstName: d.firstName ?? '', familyName: d.familyName ?? '', sex: d.sex ?? '',
    ageMode: d.birthdate === null || estimated ? 'age' : 'birthdate',
    birthdate: d.birthdate && !estimated ? d.birthdate : '',
    // This year minus the estimated year: the same year comes back from it, so it is never resent or shifted.
    estAge: d.birthdate && estimated ? String(Number(today.slice(0, 4)) - Number(d.birthdate.slice(0, 4))) : '',
    address: d.address ?? '', phones: [...d.phones], emails: [...d.emails], devotionalHost: d.devotionalHost,
    items: Object.fromEntries((d.items ?? []).filter(i => i.canEdit).map(i => [i.definitionId, {
      kind: i.kind, value: i.value ?? '', values: [...(i.values ?? [])], ...(i.kind === 'ENTRIES' ? { entries: sortEntries(i.entries ?? []) } : {}),
    }])),
    contacts: (d.contacts ?? []).map(c => ({ key: c.id, id: c.id, relationship: c.relationship, name: c.name ?? '', phone: c.phone ?? '', email: c.email ?? '' })),
  };
}

// Trimmed, blanks dropped, duplicates dropped keeping the first in place (never reordered).
function cleanList(list: string[]): string[] {
  const out: string[] = [];
  for (const raw of list) {
    const v = raw.trim();
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

// New option labels: trimmed, inner spaces collapsed, blanks and repeats (ignoring case) dropped.
function cleanLabels(list: string[]): string[] {
  const out: string[] = [];
  for (const raw of list) {
    const v = raw.trim().replace(/\s+/g, ' ');
    if (v && !out.some(o => o.toLowerCase() === v.toLowerCase())) out.push(v);
  }
  return out;
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

const isBlankContact = (c: ContactRow) => !c.name.trim() && !c.phone.trim() && !c.email.trim();
// A new row nobody filled in is dropped; any other row is sent (validateContacts has checked it).
function cleanContacts(rows: ContactRow[]): ContactInput[] {
  return rows.filter(c => !(c.id === null && c.relationship === '' && isBlankContact(c))).map(c => ({
    id: c.id, relationship: c.relationship as Relationship,
    name: c.name.trim() || null, phone: c.phone.trim() || null, email: c.email.trim() || null,
  }));
}

// The age as entered, or null when none. An estimated age becomes the year it works out to; a bad one stays
// { badAge } so validateForm can word it and diffForm never sends it.
function age(f: PersonForm, today: string): { birthdate: string } | { year: string } | { badAge: string } | null {
  if (f.ageMode === 'birthdate') return f.birthdate.trim() ? { birthdate: f.birthdate.trim() } : null;
  const year = yearFromAge(f.estAge, today);
  if (year === null) return null;
  return year === 'invalid' ? { badAge: f.estAge.trim() } : { year: String(year) };
}

const ERROR_FIELD = { birthdate: 'birthdate', age: 'estAge' } as const;

// sendBirth: the age goes even when unchanged (birthdateAgain).
export function diffForm(before: PersonForm, after: PersonForm, today: string = localToday(new Date()), sendBirth = false): PersonDetailsPatch {
  const patch: PersonDetailsPatch = {};
  const first = after.firstName.trim();
  if (first !== before.firstName.trim()) patch.firstName = first;
  const family = after.familyName.trim();
  if (family !== before.familyName.trim()) patch.familyName = family || null;
  if (after.sex !== before.sex && after.sex !== '') patch.sex = after.sex;

  const a = age(after, today), b = age(before, today);
  if (a && !('badAge' in a) && (sendBirth || JSON.stringify(a) !== JSON.stringify(b))) {
    if ('birthdate' in a) patch.birthdate = a.birthdate;
    else patch.estimatedBirthYear = Number(a.year);
  }

  const address = after.address.trim();
  if (address !== before.address.trim()) patch.address = address || null;
  for (const key of ['phones', 'emails'] as const) {
    const next = cleanList(after[key]);
    if (!sameList(next, cleanList(before[key]))) patch[key] = next;
  }
  if (after.devotionalHost !== before.devotionalHost) patch.devotionalHost = after.devotionalHost;

  const items: ItemValueInput[] = [];
  for (const [definitionId, a] of Object.entries(after.items)) {
    const b = before.items[definitionId];
    if (!b) continue;
    if (a.kind === 'ENTRIES') {
      const next = (a.entries ?? []).map(entryInput);
      if (JSON.stringify(next) !== JSON.stringify((b.entries ?? []).map(entryInput))) items.push({ definitionId, entries: next });
    } else if (a.kind === 'PROGRAMS') {
      const next = [...new Set(a.values)];
      const prev = new Set(b.values);
      const added = cleanLabels(a.newOptions ?? []);
      // New options are created (or matched) and chosen with the keys sent (cluster-notebook #211).
      if (added.length) items.push({ definitionId, values: next, newOptions: added });
      else if (next.length !== prev.size || next.some(v => !prev.has(v))) items.push({ definitionId, values: next.length ? next : null });
    } else {
      const value = a.value.trim();
      if (value !== b.value.trim()) items.push({ definitionId, value: value || null });
    }
  }
  if (items.length) patch.items = items;
  const contacts = cleanContacts(after.contacts);
  if (JSON.stringify(contacts) !== JSON.stringify(cleanContacts(before.contacts))) patch.contacts = contacts;
  return patch;
}

const MAX_AGE_YEARS = 120;

// `before` decides what can't be cleared: sex and age, once set, stay required (as they always are in SRP),
// and so does an SRP person's address.
export function validateForm(f: PersonForm, before: PersonForm, opts: { inSrp: boolean; today: string }): FormErrors {
  const errors: FormErrors = {};
  const thisYear = Number(opts.today.slice(0, 4));
  if (!f.firstName.trim()) errors.firstName = 'Enter a first name';
  if (!f.sex && (opts.inSrp || before.sex)) errors.sex = 'Choose one';

  const a = age(f, opts.today);
  const ageField = ERROR_FIELD[f.ageMode];
  // An age already on record and left alone isn't checked: an old value the checks reject must not block saving
  // other changes (#173).
  const ageUnchanged = a !== null && JSON.stringify(a) === JSON.stringify(age(before, opts.today));
  if (!a) {
    if (opts.inSrp || age(before, opts.today)) errors[ageField] = 'Enter a birthdate or an estimated age.';
  } else if (ageUnchanged) {
    // nothing to check
  } else if ('badAge' in a) {
    errors.estAge = AGE_RANGE_ERROR;
  } else if (f.ageMode === 'age') {
    // A whole age from 0 to 120 always gives a year in range.
  } else if ('birthdate' in a) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.birthdate)) errors.birthdate = 'Check the birthdate';
    else if (a.birthdate > opts.today) errors.birthdate = "Birthdate can't be in the future";
    else if (Number(a.birthdate.slice(0, 4)) < thisYear - MAX_AGE_YEARS) errors.birthdate = 'Check the year';
  }

  // SRP won't take clearing an address (srp-client review, 2026-11-29); someone it has none for may stay without.
  if (opts.inSrp && before.address.trim() && !f.address.trim()) errors.address = 'Enter an address';
  return errors;
}

// Each contact row's problem, by its index. Limits confirmed with cluster-notebook 2026-12-02.
export function validateContacts(rows: ContactRow[]): Record<number, string> {
  const errors: Record<number, string> = {};
  rows.forEach((c, i) => {
    if (isBlankContact(c)) {
      if (c.id !== null || c.relationship !== '') errors[i] = 'Enter a name, phone or email';
    } else if (c.relationship === '') errors[i] = 'Choose one';
    else if (c.name.trim().length > CONTACT_NAME_MAX) errors[i] = 'Name too long';
    else if (c.phone.trim().length > CONTACT_VALUE_MAX) errors[i] = 'Phone too long';
    else if (c.email.trim().length > CONTACT_VALUE_MAX) errors[i] = 'Email too long';
  });
  return errors;
}

// Whether closing asks "Discard your changes?". After a save that couldn't be confirmed, `confirmed` is the form
// read back from the server: when it already holds what was typed, the save went through and there's nothing to
// lose (#173).
export function askToDiscard(baseline: PersonForm, form: PersonForm, confirmed: PersonForm | null): boolean {
  return hasChanges(confirmed ?? baseline, form);
}

// For someone whose whole name was typed into the first-name field: first = all but the last word.
export function splitName(firstName: string): { firstName: string; familyName: string } | null {
  const words = firstName.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return null;
  return { firstName: words.slice(0, -1).join(' '), familyName: words[words.length - 1] };
}

// --- What SRP has, and each field's sending state -------------------------------------------------------

// ITEM: one comment item mapped to SRP, named by definitionId (stage 2b).
export type PersonField = 'FIRST_NAME' | 'FAMILY_NAME' | 'SEX' | 'BIRTHDATE' | 'ADDRESS' | 'PHONES' | 'EMAILS' | 'DEVOTIONAL_HOST' | 'ITEM';
export type PersonFieldSyncStatus = 'NOT_IN_SRP' | 'NOT_SENT_YET' | 'ON_ITS_WAY' | 'HELD' | 'CONFLICT' | 'REFUSED' | 'FAILED';
// The latest state per field; a field sent cleanly has none. After a CONFLICT the field holds SRP's kept value.
// Confirmed with cluster-notebook 2026-12-02 (their #188): definitionId is set on ITEM rows only.
export interface PersonFieldSync { field: PersonField; definitionId?: string | null; status: PersonFieldSyncStatus; code: string | null; requestedAt: string }
// plain: said quietly, nothing is wrong.
export type FieldNote = { tone: 'wait' | 'error' | 'plain'; text: string };

const SEX_LABEL: Record<Sex, string> = { FEMALE: 'Female', MALE: 'Male' };
const NOTHING = 'nothing recorded';

// One field of a person's values (ours or SRP's), in words. `values` null: SRP doesn't have the person.
export function srpText(field: PersonField, values: PersonFormSource | null): string {
  if (!values) return NOTHING;
  const text = (s: string | null) => (s && s.trim()) || NOTHING;
  switch (field) {
    case 'FIRST_NAME': return text(values.firstName);
    case 'FAMILY_NAME': return text(values.familyName);
    case 'SEX': return values.sex ? SEX_LABEL[values.sex] : NOTHING;
    case 'BIRTHDATE':
      if (!values.birthdate) return NOTHING;
      return values.birthdateIsEstimated ? `about ${values.birthdate.slice(0, 4)}` : values.birthdate;
    case 'ADDRESS': return text(values.address);
    case 'PHONES': return values.phones.length ? values.phones.join(', ') : NOTHING;
    case 'EMAILS': return values.emails.length ? values.emails.join(', ') : NOTHING;
    case 'DEVOTIONAL_HOST': return values.devotionalHost ? 'Yes' : 'No';
    // An item's SRP value isn't read back; itemSyncNote words its notes without it.
    case 'ITEM': return NOTHING;
  }
}

// Confirmed with cluster-notebook 2026-11-29 (srp-client's codes). Any other code, SRP's own (SRP_<code>)
// included, reads as a plain refusal.
export const FIELD_REFUSALS: Record<string, string> = {
  INVALID_VALUE: "SRP won't accept this value",
  OUTSIDE_WRITABLE_SCOPE: "SRP doesn't let us change this person",
  NOT_IN_SRP_RECORDS: "SRP doesn't have this person",
  // Their #515 (#486): nothing else of theirs is saved until the birthdate is entered again.
  BIRTHDATE_MISMATCH: 'SRP holds two different birthdates for them. Check the birthdate and enter it again, then make this change again.',
  // Confirmed with cluster-notebook 2026-12-02 (their #188), on an ITEM row.
  COMMENTS_LAYOUT: "SRP's comment needs tidying in SRP before this item can be sent",
};

// Whether SRP holds two birthdates for this person (cluster-notebook #515): entering the date again corrects it, even the
// same date, so the editor offers to send it unchanged. A refused move names whose birthdate it is, perhaps not theirs.
export function birthdateAgain(person: { id: string; placeSync: { code: string | null; birthdatePerson?: { id: string } | null } | null }, sync: PersonFieldSync[]): boolean {
  const move = person.placeSync;
  return sync.some(s => s.code === 'BIRTHDATE_MISMATCH') || (move?.code === 'BIRTHDATE_MISMATCH' && move.birthdatePerson?.id === person.id);
}

// The note under a field. `srpHas` is srpText of the field, used for a conflict. A locality's contact uses it too, with its
// own refusals (lib/contactSync).
export function fieldSyncNote(s: Pick<PersonFieldSync, 'status' | 'code'> | undefined, srpHas: string | null, refusals = FIELD_REFUSALS): FieldNote | null {
  if (!s) return null;
  switch (s.status) {
    case 'NOT_IN_SRP': return null;
    // Owner, 2026-11-29 (Q35): a change SRP can't take yet is saved here and shown like any other pending
    // change, with no extra wording. A 'wait' note is shown as the ⏳ moves use, its text only as the label.
    case 'ON_ITS_WAY':
    case 'NOT_SENT_YET':
      return { tone: 'wait', text: 'On its way to SRP' };
    case 'HELD': return { tone: 'error', text: HELD_TEXT };
    case 'CONFLICT': return { tone: 'error', text: `SRP has: ${srpHas ?? NOTHING}. Your change was not sent.` };
    case 'REFUSED': return { tone: 'error', text: refusals[s.code ?? ''] ?? 'SRP refused this change' };
    // Confirmed with cluster-notebook 2026-11-29: FAILED means the worker gave up; a new edit queues it again.
    // OUTCOME_UNKNOWN: it was sent but not confirmed; the next read from SRP shows what took.
    case 'FAILED':
      return s.code === 'OUTCOME_UNKNOWN'
        ? { tone: 'error', text: 'Not sure SRP took this. Check after the next update.' }
        : { tone: 'error', text: "Couldn't be sent to SRP. Edit it again to retry." };
  }
}

// --- Saving -------------------------------------------------------------------------------------------

// offline: nothing was sent. unconfirmed: sent, but no answer came back (it may have been saved; sending the
// same patch again is harmless, confirmed with cluster-notebook 2026-11-29). refused: the server said no.
export class SaveError extends Error {
  // index: which item of a list was refused (BAD_PHONE: its place in the phones sent).
  constructor(public kind: 'offline' | 'unconfirmed' | 'refused', message = '', public code?: string, public index?: number) {
    super(message);
  }
}

// create: Add person, where a lost answer may already have made them (coordinator's review of #406).
export function saveFailureMessage(e: SaveError, { create = false }: { create?: boolean } = {}): string {
  switch (e.kind) {
    case 'offline': return 'No connection. Nothing was saved.';
    case 'unconfirmed': return create
      ? "Couldn't confirm the save. They may already be added: check the list under the name."
      : "Couldn't confirm the save. Try again; saving the same change twice is harmless.";
    case 'refused': return e.message || "Couldn't save.";
  }
}

// The field a refusal belongs to, so its words show under that field. BIRTHDATE_* go to whichever age input
// is shown.
export const CODE_FIELD: Partial<Record<string, keyof FormErrors>> = {
  FIRST_NAME_REQUIRED: 'firstName',
  SEX_REQUIRED: 'sex',
  BIRTHDATE_REQUIRED: 'birthdate',
  BIRTHDATE_IMPLAUSIBLE: 'birthdate',
  BIRTH_TWO_WAYS: 'birthdate',
  ADDRESS_REQUIRED: 'address',
  HOUSEHOLD_CHANGE_PENDING: 'address',
  CONTACT_EMPTY: 'contacts',
  CONTACT_NAME_TOO_LONG: 'contacts',
  CONTACT_VALUE_TOO_LONG: 'contacts',
  CONTACT_NOT_FOUND: 'contacts',
  BAD_PHONE: 'phones',
};

// The row of the form a sent list's item came from: a save sends a list trimmed, without blanks or repeats
// (cleanList). -1 when there is no such item.
export function sentRow(list: string[], index: number): number {
  const sent = cleanList(list);
  const value = sent[index];
  return value === undefined ? -1 : list.findIndex(v => v.trim() === value);
}

// What a save's answer means. A server failure without a code (a 5xx: a timeout or a lost connection on the
// way to cluster-notebook) may come after the save went through, so it is unconfirmed, not refused.
export function saveAnswerError(status: number, data: { details?: unknown; error?: string; code?: string; index?: number } | null): SaveError | null {
  const ok = status >= 200 && status < 300;
  if (ok && data?.details) return null;
  if (ok || (status >= 500 && !data?.code)) return new SaveError('unconfirmed');
  return new SaveError('refused', data?.error ?? '', data?.code, typeof data?.index === 'number' ? data.index : undefined);
}

// Whether there is anything to save, counting an emptied sex or age, or a bad estimated age: diffForm sends nothing for those, but
// Save must still be offered so validation can say they are needed.
export function hasChanges(before: PersonForm, after: PersonForm, today: string = localToday(new Date()), sendBirth = false): boolean {
  if (Object.keys(diffForm(before, after, today, sendBirth)).length > 0) return true;
  const a = age(after, today);
  if (a !== null && 'badAge' in a) return true;
  return (before.sex !== '' && after.sex === '') || (age(before, today) !== null && a === null);
}

// The note under one item (stage 2b): its own ITEM row. A conflict can't say what SRP has: its value isn't read back.
export function itemSyncNote(sync: PersonFieldSync[], definitionId: string): FieldNote | null {
  const s = sync.find(x => x.field === 'ITEM' && x.definitionId === definitionId);
  if (s?.status === 'CONFLICT') return { tone: 'error', text: 'SRP has a different value. Your change was not sent.' };
  return fieldSyncNote(s, null);
}

// Whether any field shows the pending mark, so the open screen re-reads until it changes (as moves do).
// NOT_SENT_YET is included: it looks the same to the user (owner, Q35), and once a kind is approved it moves on.
export function isPending(sync: PersonFieldSync[]): boolean {
  return sync.some(s => s.status === 'ON_ITS_WAY' || s.status === 'NOT_SENT_YET');
}

// "Hosts devotionals" is yes/no (owner, 2026-11-30). Yes keeps what was recorded (a Co-host stays Co-host, so leaving
// it on yes sends nothing); yes on someone with nothing recorded records a host; no clears it.
export function hostChoice(yes: boolean, before: DevotionalHost): DevotionalHost {
  return yes ? before ?? 'HOST' : null;
}

// The age shown (grey, never sent) by the Age field, from what is typed; today is YYYY-MM-DD. A birthdate gives
// "Age 34"; an estimated age the year it is sent as, "→ born about 1996". Nothing while the date is incomplete or in the future.
export function ageText(f: PersonForm, today: string): string | null {
  const thisYear = Number(today.slice(0, 4));
  if (f.ageMode === 'age') {
    const year = yearFromAge(f.estAge, today);
    return typeof year === 'number' ? bornAboutText(year) : null;
  }
  const d = f.birthdate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today) return null;
  const birthdayPassed = today.slice(5) >= d.slice(5);
  return `Age ${thisYear - Number(d.slice(0, 4)) - (birthdayPassed ? 0 : 1)}`;
}

// Add person: after a create whose answer was lost, the next Save asks first, since it may make them twice.
export function goAheadWithCreate(unconfirmed: boolean, ask: (q: string) => boolean = q => window.confirm(q)): boolean {
  return !unconfirmed || ask('Add them again?');
}
