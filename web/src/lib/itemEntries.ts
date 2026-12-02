import type { AgeCategory } from './clusterNotebook/people';
import { AGE_LABELS } from './people';

// Entries by year (ENTRIES items: Summer of Service, cluster-notebook #206): each a year, a program (an option key), and
// optionally a name, a session and an age category. Browser-safe. cluster-notebook checks the same again (ITEM_BAD_VALUE).

// ageCategory null: not known when the entry was made.
export interface YearEntry { year: number; program: string; name: string | null; session: number | null; ageCategory: AgeCategory | null }
// What is sent: ageCategory left out means the person's own.
export type YearEntryInput = Omit<YearEntry, 'ageCategory'> & { ageCategory?: AgeCategory };
// A combination offered for a year (itemEntryChoices). people 0: listed, but nobody has it yet.
export interface EntryChoice { program: string; name: string | null; session: number | null; people: number }
// An entry as typed.
export interface EntryDraft { year: string; program: string; name: string; session: string; ageCategory: AgeCategory | '' }
type Option = { key: string; label: string };

export const ENTRY_YEAR_MIN = 1900;
export const ENTRY_YEAR_MAX = 2100;
const SESSION_MAX = 99;
// Confirmed with cluster-notebook 2026-12-02 (their #206): it becomes part of SRP's tag, so ASCII letters and digits only,
// with a letter, 40 at most.
const NAME = /^[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*$/;
const NAME_MAX = 40;

// Newest year first; entries of the same year keep their order.
export function sortEntries(list: YearEntry[]): YearEntry[] {
  return [...list].sort((a, b) => b.year - a.year);
}

export function entryText(e: YearEntry, programs: Option[]): string {
  return [
    String(e.year),
    programs.find(o => o.key === e.program)?.label ?? e.program,
    e.name,
    e.session !== null ? `Session ${e.session}` : null,
    e.ageCategory ? AGE_LABELS[e.ageCategory] : null,
  ].filter(Boolean).join(' · ');
}

// Two entries are the same one when year, program, name (ignoring case) and session match; the age category doesn't count
// (confirmed with cluster-notebook 2026-12-02).
export function sameEntry(a: Pick<YearEntry, 'year' | 'program' | 'name' | 'session'>, b: Pick<YearEntry, 'year' | 'program' | 'name' | 'session'>): boolean {
  return a.year === b.year && a.program === b.program && a.session === b.session
    && (a.name ?? '').toLowerCase() === (b.name ?? '').toLowerCase();
}

const whole = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

export function validateDraft(d: EntryDraft, programs: Option[], existing: YearEntry[]): string | null {
  const year = whole(d.year);
  if (!(year >= ENTRY_YEAR_MIN && year <= ENTRY_YEAR_MAX)) return `Enter a year from ${ENTRY_YEAR_MIN} to ${ENTRY_YEAR_MAX}`;
  if (!programs.some(o => o.key === d.program)) return 'Choose a program';
  if (d.name.trim() && (!NAME.test(d.name.trim()) || d.name.trim().length > NAME_MAX)) return `Name: one word of letters and digits, ${NAME_MAX} at most`;
  if (d.session.trim()) {
    const session = whole(d.session);
    if (!(session >= 1 && session <= SESSION_MAX)) return `Session: a number from 1 to ${SESSION_MAX}`;
  }
  const entry = draftEntry(d);
  if (existing.some(x => sameEntry(x, entry))) return 'Already listed';
  return null;
}

export function draftEntry(d: EntryDraft): YearEntry {
  return {
    year: Number(d.year.trim()), program: d.program,
    name: d.name.trim() || null, session: d.session.trim() ? Number(d.session.trim()) : null,
    ageCategory: d.ageCategory || null,
  };
}

export const emptyDraft = (year: number, ageCategory: AgeCategory | null): EntryDraft =>
  ({ year: String(year), program: '', name: '', session: '', ageCategory: ageCategory ?? '' });

// The dropdowns when adding (owner, 2026-12-02: one entry at a time from year, program, name and session, not a button
// per combination). Each offers what that year's combinations have for the choices made so far, with how many people.
export interface Counted<T> { value: T; people: number }

// The programs used that year first; each group keeps the item's option order. No count: summed over combinations it
// would count a person once per entry.
export function programOrder<O extends Option>(programs: O[], choices: EntryChoice[]): O[] {
  const used = new Set(choices.map(c => c.program));
  return [...programs.filter(o => used.has(o.key)), ...programs.filter(o => !used.has(o.key))];
}

function tally<T>(values: { key: string; value: T; people: number }[]): Counted<T>[] {
  const out = new Map<string, Counted<T>>();
  for (const v of values) {
    const seen = out.get(v.key);
    if (seen) seen.people += v.people; else out.set(v.key, { value: v.value, people: v.people });
  }
  return [...out.values()];
}

// null is "no name". Names that differ only in case are one name, shown as first seen. people is summed over sessions,
// so someone in two sessions of one name that year counts twice (rare).
export function nameChoices(choices: EntryChoice[], program: string): Counted<string | null>[] {
  return tally(choices.filter(c => c.program === program).map(c => ({ key: (c.name ?? '').toLowerCase(), value: c.name, people: c.people })));
}

// name as typed or picked; blank is no name.
export function sessionChoices(choices: EntryChoice[], program: string, name: string): Counted<number | null>[] {
  const want = name.trim().toLowerCase();
  return tally(choices.filter(c => c.program === program && (c.name ?? '').toLowerCase() === want)
    .map(c => ({ key: String(c.session), value: c.session, people: c.people })));
}

export const peopleText = (n: number) => (n === 0 ? 'no one yet' : `${n} ${n === 1 ? 'person' : 'people'}`);

export function entryInput(e: YearEntry): YearEntryInput {
  const { ageCategory, ...rest } = e;
  return ageCategory ? { ...rest, ageCategory } : rest;
}

// The years offered when adding: this year, then the years that already have entries, newest first.
export function yearChoices(years: number[], thisYear: number): number[] {
  return [...new Set([thisYear, ...years])].sort((a, b) => b - a);
}
