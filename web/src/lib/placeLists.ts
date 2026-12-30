import type { DatePrecision } from '@kalantar-bahai/activity-ui';
import { dateRange, summaryLine, type SummaryActivity } from './activityView';
import type { Household } from './clusterNotebook/households';
import type { NucleusPerson } from './clusterNotebook/people';
import { familyEntries, type FamilyEntry } from './households';
import type { PlaceShow } from './nucleusUrl';
import { toPersonRow, type PersonRow } from './people';

// The People, Families and Activities of a locality's or cluster's page (#495): a page at a time, searched and sorted
// by cluster-notebook. Browser-safe: no server imports.
export const PAGE = 50;

const SORTS = { people: ['FAMILY_NAME', 'FIRST_NAME'], families: ['NAME', 'ADDRESS'], activities: [''] } as const;
export type ListKind = keyof typeof SORTS;
// filter and age (#538): the People card's, 'all' when left out. A filter is a key of placeFilters (lib/people), passed on
// as it is, since cluster-notebook matches nobody for one it doesn't know; an age is an AgeCategory.
export type ListFilters = { filter?: string; age?: string };
// type: one kind of activity (#538), for a place's list of children's classes, groups or study circles.
export type ActivityType = 'cc' | 'jyg' | 'sc';
export type ListQuery = PlaceShow & ListFilters & { kind: ListKind; search: string; sort: string; finished: boolean; type?: ActivityType | null };
// countOnly: one row, for its total (#542: the People card's "x of y" and "N more without filters").
export type ListParams = ListQuery & { id: string; offset: number; filter: string; age: string; countOnly?: boolean };
const TYPES: ActivityType[] = ['cc', 'jyg', 'sc'];
const AGES = ['all', 'CHILD', 'JUNIOR_YOUTH', 'YOUTH', 'ADULT'] as const;

export function listQuery(id: string, q: ListQuery): string {
  const filter: Record<string, string> = q.filter && q.filter !== 'all' ? { filter: q.filter } : {};
  const age: Record<string, string> = q.age && q.age !== 'all' ? { age: q.age } : {};
  return new URLSearchParams({ id, kind: q.kind, side: q.side, registered: q.registered, search: q.search, sort: q.sort, ...(q.finished ? { finished: '1' } : {}), ...filter, ...age, ...(q.type ? { type: q.type } : {}) }).toString();
}

// cluster-notebook's names for them (their #564, confirmed 2026-12-20): ALL and RESIDENT in capitals, a role key as it is.
export function filterArgs(q: ListFilters): { filter: string; ageCategory: string | null } {
  const f = q.filter ?? 'all';
  return { filter: f === 'all' || f === 'resident' ? f.toUpperCase() : f, ageCategory: !q.age || q.age === 'all' ? null : q.age };
}

// Rows added to those shown, nobody twice: someone added meanwhile moves the pages along.
export function addRows<T extends { id: string }>(shown: T[], next: T[]): T[] {
  const ids = new Set(shown.map(r => r.id));
  return [...shown, ...next.filter(r => !ids.has(r.id))];
}

// The first page, and the next ones until as many rows are in as were shown (#514).
export async function readShown<T extends { id: string }>(read: (offset: number) => Promise<{ total: number; rows: T[] }>, shown: number): Promise<{ total: number; rows: T[] }> {
  let { total, rows } = await read(0);
  while (rows.length < Math.min(shown, total)) {
    const next = await read(rows.length);
    const all = addRows(rows, next.rows);
    total = next.total;
    if (all.length === rows.length) break;
    rows = all;
  }
  return { total, rows };
}

// Null without a place or a known kind; anything else unknown is as if it were left out.
export function listParams(p: URLSearchParams): ListParams | null {
  const id = p.get('id')?.trim(), kind = p.get('kind') as ListKind;
  if (!id || !Object.hasOwn(SORTS, kind)) return null;
  const one = <T extends string>(key: string, known: readonly T[]): T => known.find(k => k === p.get(key)) ?? known[0];
  const offset = Number(p.get('offset'));
  return {
    id, kind, side: one('side', ['EVERYONE', 'NOT_IN_NUCLEUS']), registered: one('registered', ['ALL', 'REGISTERED', 'NOT_REGISTERED']),
    search: p.get('search')?.trim() ?? '', sort: one<string>('sort', SORTS[kind]), finished: p.get('finished') === '1',
    filter: p.get('filter')?.trim() || 'all', age: one<string>('age', AGES), type: TYPES.find(t => t === p.get('type')) ?? null,
    offset: Number.isInteger(offset) && offset > 0 ? offset : 0,
    ...(p.get('count') === '1' ? { countOnly: true } : {}),
  };
}

// Confirmed with cluster-notebook 2026-12-19 (their #536). nucleus: where they live, else one of the place's nuclei where
// they hold a role. canOpenDetails: whether personDetails answers for them; never for an ABM or ABM-Assistant.
// The row itself is a nucleus's (NucleusPerson; confirmed 2026-12-20 for #542), so both pages show the same card.
export type PlacePersonAnswer = NucleusPerson & { nucleus: { name: string } | null; isRegistered: boolean | null; canOpenDetails: boolean | null };
export type PlacePerson = PersonRow & { canOpen: boolean };

export function personRow(p: PlacePersonAnswer): PlacePerson {
  return { ...toPersonRow(p), ...(p.nucleus ? { nucleus: p.nucleus.name } : {}), hidden: false, hide: null, canOpen: p.canOpenDetails === true };
}

// The same Household as a nucleus's families (#542). canChange: whether this caller may change the family here (#538):
// all its members in no nucleus, and allowed.
export type PlaceFamilyAnswer = Household & { nucleus: { name: string } | null; canChange?: boolean | null };
export type PlaceFamily = FamilyEntry & { id: string; canChange: boolean };

export function familyRow(h: PlaceFamilyAnswer): PlaceFamily {
  const [entry] = familyEntries([{ ...h, nucleus: h.nucleus ?? undefined }], []);
  return { ...entry, id: h.id, canChange: h.canChange === true };
}

// placeName is the nucleus's name when there is a nucleusId, else the place SRP holds it at (already in the title).
export type PlaceActivityAnswer = SummaryActivity & {
  id: string; startDate: string | null; endDate: string | null; completed: boolean; nucleusId: string | null; placeName: string;
  startDatePrecision?: DatePrecision | null; endDatePrecision?: DatePrecision | null;
};
export type PlaceActivity = { id: string; line: string; detail: string };

export function activityRow(a: PlaceActivityAnswer): PlaceActivity {
  const dates = a.completed ? dateRange(a.startDate, a.endDate, a.startDatePrecision, a.endDatePrecision) : '';
  return { id: a.id, line: summaryLine(a), detail: [a.nucleusId ? a.placeName : 'No nucleus', dates].filter(Boolean).join(' · ') };
}
