// People card (phase 1): pure decisions, tested in people.test.ts.
// Also age, devotional host, personal details and activities.
import { NO_START_DATE } from './activityDates';
import type { AddressParts } from './addressGroups';
import type { PersonSummary, AgeCategory, PersonHide, DevotionalHostRole, MoveContext, Participation, MoveResult, NucleusPerson, Household, PermissionSet, PersonDetails, PlaceSummary, PlaceSync, PersonName } from './clusterNotebook';
import { individualDisplayName } from './personName';
import { INFORMAL_WORKER_TYPES } from './config';

// name: "Ana Lopez"; familyFirst: "Lopez, Ana", shown when the list is sorted by family name.
export type PersonRow = {
  id: string; name: string; familyFirst: string; roles: string[]; isResident: boolean;
  place: PlaceSummary | null; placeSync: PlaceSync | null; inSrp: boolean;
  ageCategory: AgeCategory | null; devotionalHost: DevotionalHostRole | null;
  // What was recognised in the address, for grouping by street and building (stage 4a); null when nothing was.
  addressParts?: AddressParts | null;
  // The caution's warning, shown as ⚠ first in the marks (stage 5); null when none.
  cautionWarning?: string | null;
  participates: boolean; inSpaces: boolean; facilitates: boolean; participation: Participation[];
  hidden: boolean; hide: PersonHide | null;
  // Who else moves with them (null: no household).
  household?: Household | null;
  // The nucleus the row belongs to: the page's own, or a child's on a parent page (#189). Edits use it.
  nucleus?: string;
};
type PeopleSort = 'first' | 'family';

export const SEARCH_LIMIT = 20;

// Display order for known roles, with the label and icon each shows in the card.
const ROLES: { role: string; label: string; icon: string }[] = [
  { role: 'member', label: 'Member', icon: '👤' },
  { role: 'promoter', label: 'Promoting', icon: '📣' },
  { role: 'protagonist', label: 'Helping Others', icon: '👥' },
  { role: 'accompanier', label: 'Accompanying', icon: '🤝' },
  { role: 'contact', label: 'Contact', icon: '★' },
];
const KNOWN_ROLES = ROLES.map(r => r.role);
export const RESIDENT = { label: 'Resident', icon: '🏠' };
export const DEVOTIONAL_HOST = { label: 'Devotional host', icon: '🕯' };
export const FACILITATES = { label: 'Facilitating', icon: '🎓' };
export const PARTICIPATES = { label: 'In educational activities', icon: '📖' };
const ACTIVITY_TYPES: Record<string, string> = { cc: "Children's class", jyg: 'Junior youth group', sc: 'Study circle' };
export const AGE_LABELS: Record<AgeCategory, string> = {
  CHILD: 'Child', JUNIOR_YOUTH: 'Junior Youth', YOUTH: 'Youth', ADULT: 'Adult',
};

// Names like "Hazelside" repeat across localities, so search results show the whole path.
export function placePath(place: Pick<PlaceSummary, 'name' | 'type' | 'cluster' | 'locality'> | null): string {
  if (!place) return '';
  return [place.cluster, place.locality, place.name].filter(Boolean).join(' › ');
}

// The cluster a place is in; a cluster's own place has none, as it is the cluster.
export function placeCluster(place: Pick<PlaceSummary, 'name' | 'type' | 'cluster'> | null | undefined): string | null {
  return (place?.type === 'CLUSTER' ? place.name : place?.cluster) ?? null;
}

// One search result as the client gets it (GET /api/individuals).
export function toFoundIndividual(ind: PersonSummary & { household?: Household | null; ageCategory?: AgeCategory | null; address?: string | null }) {
  return {
    id: ind.id, name: individualDisplayName(ind), place: placePath(ind.place),
    // For a move in: their current place's home nucleus, to ask about their roles there.
    homeNucleus: ind.place?.homeNucleus ?? null, placeId: ind.place?.id ?? null,
    household: ind.household ?? null,
    // The pickers' two lines (#201): "Name (age)", then the address (null unless the caller may edit them).
    ageCategory: ind.ageCategory ?? null, address: ind.address ?? null,
    // For the SRP dot after the name in the pickers (#371).
    inSrp: ind.inSrp,
  };
}

export function roleLabel(role: string): { label: string; icon: string | null } {
  const known = ROLES.find(r => r.role === role);
  return known ? { label: known.label, icon: known.icon } : { label: role, icon: null };
}

// Same rule as /api/workers: informal roles need only canAssignRoles; every other role must
// also be in assignableRoles (fail closed).
export function canEditRole(p: PermissionSet, role: string): boolean {
  if (!p.canAssignRoles) return false;
  return (INFORMAL_WORKER_TYPES as readonly string[]).includes(role) || p.assignableRoles.includes(role);
}

// Known roles first in display order, then any others alphabetically.
export function sortRoles(roles: string[]): string[] {
  const known = KNOWN_ROLES.filter(r => roles.includes(r));
  const other = [...new Set(roles.filter(r => !KNOWN_ROLES.includes(r)))].sort();
  return [...known, ...other];
}

// Roles the editor offers: 'member' only on a nucleus that has no Setting of its own (isHome: any Neighborhood; there, belonging is the member role;
// on a Neighborhood it is residence), then the other known roles, then any other role the person already holds.
export function editorRoleList(isHome: boolean, held: string[]): string[] {
  const known = KNOWN_ROLES.filter(r => r !== 'member');
  return sortRoles([...(isHome ? [] : ['member']), ...known, ...held]);
}

// The main filter follows the Overview card's order (owner, 2026-11-21): Promoting, Devotional host,
// In educational activities, Participating (named in a space), Facilitating, Helping Others, Accompanying; then Contact and any other role someone holds.
// Every one of these always shows, so the list doesn't change from nucleus to nucleus.
const PRIMARY_FILTERS: { key: string; label: string }[] = [
  { key: 'promoter', label: roleLabel('promoter').label },
  { key: 'devotional-host', label: DEVOTIONAL_HOST.label },
  { key: 'educational', label: PARTICIPATES.label },
  { key: 'participating', label: 'Participating' },
  { key: 'facilitating', label: FACILITATES.label },
  { key: 'protagonist', label: roleLabel('protagonist').label },
  { key: 'accompanier', label: roleLabel('accompanier').label },
];
export function peopleFilters(rows: PersonRow[], isHome: boolean): { key: string; label: string }[] {
  const listed = PRIMARY_FILTERS.map(f => f.key);
  const rest = sortRoles([...KNOWN_ROLES, ...rows.flatMap(r => r.roles)]).filter(role => role !== 'member' && !listed.includes(role));
  return [
    { key: 'all', label: 'All' },
    ...(isHome ? [{ key: 'resident', label: RESIDENT.label }] : [{ key: 'member', label: roleLabel('member').label }]),
    ...PRIMARY_FILTERS,
    ...rest.map(role => ({ key: role, label: roleLabel(role).label })),
    { key: 'hidden', label: 'Hidden' },
  ];
}

// A locality's or cluster's People card (#538, owner Q250): Resident means lives in this place; no Member, no Hidden.
// The same list on every place, as a nucleus's is.
export function placeFilters(): { key: string; label: string }[] {
  return peopleFilters([], true).filter(f => f.key !== 'hidden');
}

// The second filter: age category, every one always listed, youngest first.
export const AGE_FILTERS: { key: 'all' | AgeCategory; label: string }[] = [
  { key: 'all', label: 'All ages' },
  ...(Object.keys(AGE_LABELS) as AgeCategory[]).map(a => ({ key: a, label: AGE_LABELS[a] })),
];

// With children included (a parent page, #189), Resident and Member both mean "belongs to the nucleus their row is from":
// a resident there (a Neighborhood) or a member there (a Network). Owner 2026-12-14, so a parent never opens near-empty.
function belongs(r: PersonRow): boolean {
  return r.isResident || r.roles.includes('member');
}

export function matchesFilter(r: PersonRow, filter: string, withChildren = false): boolean {
  if (filter === 'hidden') return r.hidden;
  if (r.hidden) return false;
  if (filter === 'all') return true;
  if (withChildren && (filter === 'resident' || filter === 'member')) return belongs(r);
  if (filter === 'resident') return r.isResident;
  if (filter === 'educational') return r.participates;
  if (filter === 'participating') return r.inSpaces;
  if (filter === 'facilitating') return r.facilitates;
  if (filter === 'devotional-host') return r.devotionalHost !== null;
  return r.roles.includes(filter);
}

export function filterPeople(rows: PersonRow[], filter: string, search: string, age: 'all' | AgeCategory = 'all', withChildren = false): PersonRow[] {
  const q = search.trim().toLowerCase();
  return rows.filter(r =>
    matchesFilter(r, filter, withChildren) &&
    (age === 'all' || r.ageCategory === age) &&
    (!q || r.name.toLowerCase().includes(q)));
}

// The first filter the People card starts on (owner 2026-12-14): Resident on a home nucleus, Member elsewhere, the
// option peopleFilters offers by type. If nobody visible matches but there are people, All, so it never opens empty.
export function defaultPeopleFilter(rows: PersonRow[], isHome: boolean, withChildren: boolean): string {
  const start = isHome ? 'resident' : 'member';
  const visible = rows.filter(r => !r.hidden);
  return visible.length > 0 && !visible.some(r => matchesFilter(r, start, withChildren)) ? 'all' : start;
}

// Whether the filters leave someone out (a hidden person is under Hidden, not this). After someone picked through
// + Add is saved, the People card switches to All and All ages if so (owner 2026-12-14).
export function hiddenByFilters(r: PersonRow, filter: string, age: 'all' | AgeCategory, withChildren: boolean): boolean {
  return !r.hidden && (!matchesFilter(r, filter, withChildren) || (age !== 'all' && r.ageCategory !== age));
}

// How many people match the search but are left out by the filters ("N more match without the filters", as on
// Admin → Roles). Hidden people are not counted; none without a search or with nothing filtered.
export function moreWithoutFilters(rows: PersonRow[], filter: string, age: 'all' | AgeCategory, search: string, withChildren: boolean): number {
  if (!search.trim() || (filter === 'all' && age === 'all')) return 0;
  const shown = filterPeople(rows, filter, search, age, withChildren).filter(r => !r.hidden).length;
  return filterPeople(rows, 'all', search, 'all', withChildren).length - shown;
}

// The total line under the list: "85 people", or "12 of 85 people" while a filter or search narrows it.
export function peopleCountLabel(shown: number, total: number, hidden = false): string {
  if (hidden) return shown === total ? `${total} hidden` : `${shown} of ${total} hidden`;
  const noun = total === 1 ? 'person' : 'people';
  return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
}

// The new ordered id list for one role after ticking (on) or unticking a person.
// A single-person role (contact) is replaced rather than appended to.
export function nextRoleIds(current: string[], personId: string, on: boolean, single: boolean): string[] {
  if (!on) return current.filter(id => id !== personId);
  if (single) return [personId];
  return current.includes(personId) ? current : [...current, personId];
}

// "Example, Ana (Annie)", for a list by family name.
export function familyFirstName(ind: PersonName): string {
  const given = [ind.firstName, ind.middleNames].map(p => p?.trim()).filter(Boolean).join(' ');
  const family = ind.familyName?.trim();
  return family
    ? (given ? `${family}, ${given}` : family) + (ind.nickname ? ` (${ind.nickname})` : '')
    : individualDisplayName(ind);
}

export function toPersonRow(p: NucleusPerson): PersonRow {
  const ind = p.individual;
  return {
    id: ind.id, name: individualDisplayName(ind), familyFirst: familyFirstName(ind), roles: p.roles, isResident: p.isResident,
    place: ind.place, placeSync: ind.placeSync, inSrp: ind.inSrp,
    ageCategory: p.ageCategory, devotionalHost: p.devotionalHost,
    participates: p.participates, inSpaces: p.inSpaces, facilitates: p.facilitates, participation: p.participation,
    hidden: p.hidden, hide: p.hide, household: ind.household, addressParts: p.addressParts ?? null,
    cautionWarning: p.cautionWarning ?? null,
  };
}

// Routes ask cluster-notebook for SEARCH_LIMIT + 1 people, so a full extra one means "there are more".
export function limitResults<T>(items: T[]): { items: T[]; more: boolean } {
  return { items: items.slice(0, SEARCH_LIMIT), more: items.length > SEARCH_LIMIT };
}

export function sortPeople(rows: PersonRow[], by: PeopleSort): PersonRow[] {
  const key = (r: PersonRow) => (by === 'family' ? r.familyFirst : r.name);
  return [...rows].sort((a, b) => key(a).localeCompare(key(b), undefined, { sensitivity: 'base' }));
}

// ---- Moves ----

export type MoveTarget = { id: string; name: string; path: string };

const target = (p: PlaceSummary): MoveTarget => ({ id: p.id, name: p.name, path: placePath(p) });

// Only a nucleus with its own Setting (isHome: any Neighborhood; inSrp = linked to SRP) has people to move; any other nucleus has members instead.
// here: this nucleus's own Setting (move in). out: where moving out goes, by id, never name, as
// cluster-notebook gives it. srpAt: for a nucleus not in SRP, the SRP neighbourhood it stands in.
export function moveTargets(ctx: MoveContext): { here: MoveTarget | null; out: MoveTarget | null; srpAt: string | null } {
  const loc = ctx.location;
  if (!ctx.isHome || !loc || loc.type !== 'SETTING') return { here: null, out: null, srpAt: null };
  return {
    here: target(loc),
    out: ctx.moveOutPlace ? target(ctx.moveOutPlace) : null,
    srpAt: ctx.inSrp ? null : ctx.srpPlace?.name ?? null,
  };
}

// Shown when moving someone in to a Neighborhood SRP doesn't know yet: SRP keeps them at srpAt meanwhile.
export function srpAtNote(srpAt: string | null): string | null {
  return srpAt ? `In SRP they'll be at ${srpAt} until this nucleus is sent to SRP.` : null;
}

const REFUSALS: Record<string, string> = {
  FN_NOT_IN_LOCALITY: "That neighbourhood isn't in their locality",
  OUT_OF_SCOPE: "SRP doesn't let us change this person",
  NOT_IN_SRP_RECORDS: "SRP doesn't have this person",
  HOUSEHOLD_MOVES_TOGETHER: 'Households move together',
  // cluster-notebook #515 (#486): SRP saves nothing for someone it holds two birthdates for until it is entered again.
  BIRTHDATE_MISMATCH: 'SRP holds two different birthdates for them or their family contact',
};

// The reason words for a refused move, without the "undone" ending.
export function refusalText(code: string | null): string {
  return REFUSALS[code ?? ''] ?? code ?? 'no reason given';
}

const isHeld = (sync: PlaceSync) => sync.status === 'pending' && sync.code === 'HOUSEHOLD_DIFFERS_IN_SRP';
// Also shown for a held address edit (person edit).
export const HELD_TEXT = '⚠️ Not in SRP yet: household differs';

// What a row shows about the person's latest move. Keys off `code`, never the raw error text.
export function syncNote(sync: PlaceSync | null): { tone: 'wait' | 'error'; text: string } | { tone: 'held'; text: string; detail: string } | null {
  if (!sync) return null;
  // Confirmed with cluster-notebook 2026-11-29 (their #85): a move is held, not sent, while SRP's household
  // differs from ours. It goes once they match, or is dropped by moving the person back. Wording: owner, 2026-11-29.
  if (isHeld(sync)) {
    return {
      tone: 'held', text: HELD_TEXT,
      detail: 'SRP has a different household for them. Moving them back cancels this move.',
    };
  }
  switch (sync.status) {
    case 'pending':
    case 'in_flight':
      return { tone: 'wait', text: 'On its way to SRP' };
    case 'refused':
      if (sync.code === 'BIRTHDATE_MISMATCH') {
        const why = sync.birthdatePerson ? `SRP holds two different birthdates for ${individualDisplayName(sync.birthdatePerson)}` : REFUSALS.BIRTHDATE_MISMATCH;
        return { tone: 'error', text: `${why}. The move was undone. Check the birthdate and enter it again, then move them again.` };
      }
      return { tone: 'error', text: `${REFUSALS[sync.code ?? ''] ?? `SRP refused the move (${sync.code ?? 'no reason given'})`}. The move was undone.` };
    case 'failed':
      return { tone: 'error', text: `Couldn't reach SRP: ${sync.code ?? 'unknown error'}` };
    default:
      return null;
  }
}

const MOVE_ERRORS: Record<string, string> = {
  FORBIDDEN: "You can't move this person",
  OTHER_CLUSTER: 'This person is in another cluster',
  NOT_FOUND: 'Person not found',
};

export function moveResultError(r: MoveResult): string | null {
  if (r.moved || r.code === 'ALREADY_THERE') return null;
  return MOVE_ERRORS[r.code ?? ''] ?? `The move didn't happen (${r.code ?? 'no reason given'})`;
}

// The result for the person picked. With the household, results come one per person moved, in no promised order,
// so match by id. A refusal can carry no person; it is the picked person's only when no result names them.
export function pickMoveResult(results: MoveResult[], individualId: string): MoveResult | undefined {
  return results.find(r => r.individual?.id === individualId) ?? results.find(r => r.individual === null);
}

// Roles to clear at the nucleus someone is leaving: none if they keep them, else those the caller may change.
export function rolesToClear(held: string[], editable: (role: string) => boolean, keep: boolean): string[] {
  return keep ? [] : held.filter(editable);
}

// True while any row's move is still on its way to SRP (the card re-reads until it lands).
export function isMoving(rows: PersonRow[]): boolean {
  return rows.some(r => r.placeSync && !isHeld(r.placeSync) && (r.placeSync.status === 'pending' || r.placeSync.status === 'in_flight'));
}

// The roles the caller may change on a nucleus: known roles plus any held there, filtered by canEditRole.
// Sent with /api/people so the card can ask about roles at someone's old nucleus.
export function editableRoles(p: PermissionSet, rows: PersonRow[]): string[] {
  return sortRoles([...KNOWN_ROLES, ...rows.flatMap(r => r.roles)]).filter(role => canEditRole(p, role));
}

// Shown by the diagram and the Overview when the "(x)" counts cover Neighborhoods under this one (nucleiCounted
// includes this nucleus itself). area (#550): an Area's are over what it includes.
export function groupCountsNote(nucleiCounted: number | undefined, area = false): string | null {
  const below = (nucleiCounted ?? 1) - 1;
  if (below < 1) return null;
  if (area) return `Counts in parentheses are for the ${below} neighborhood${below === 1 ? '' : 's'} it includes.`;
  return `Counts in parentheses include the ${below} neighborhood${below === 1 ? '' : 's'} under this one.`;
}

// Overview (owner, 2026-11-19): the count of named people shows beside an estimate only when it tells
// you something: when it differs from the typed number. Nothing typed and no one named shows nothing.
export function namedToShow(estimate: string, named: number | undefined): number | undefined {
  if (named === undefined) return undefined;
  const typed = estimate.trim();
  if (typed === '' ? named === 0 : Number(typed) === named) return undefined;
  return named;
}

// ---- Phase A: person details ----

// A check shown as a pill: green for a positive, red for an expired background check.
type CheckPill = { text: string; tone: 'ok' | 'danger' };

// What the details panel shows: only values SRP has. `summary` sits under the name ("Age 34 · Registered"); each phone and email is its own (tappable) line; `empty` when SRP has nothing at all.
// A person's details as the panel shows them. Someone only in this app shows theirs like anyone else; the red dot
// already marks them (owner, 2026-12-01).
export type DetailsView = { summary: string | null; checks: CheckPill[]; phones: string[]; emails: string[];
  address: string | null; empty: boolean };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// SRP's ISO date as "Mar 2, 2019". Anything not YYYY-MM-DD is shown as given.
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  return m && month ? `${month} ${Number(m[3])}, ${m[1]}` : iso;
}

// Up to two letters for the avatar: the first and last word of the name.
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toUpperCase();
}

// Dates are ISO strings, so plain string comparison decides "expired".
export function detailsView(d: PersonDetails, today: string): DetailsView {
  // Only a positive shows: "not registered" and "not cleared" read like no record (owner, 2026-11-20).
  // No registration date and no valid-to date on a current check; only an expired check keeps its date
  // (owner, 2026-11-25).
  const registration = d.isRegistered ? 'Registered' : null;
  const age = d.estimatedAge === null ? null : `Age ${d.estimatedAge}`;
  const summaryParts = [age, registration].filter((x): x is string => x !== null);
  const exp = d.checks?.backgroundCheckExpiration ?? null;
  const checks: CheckPill[] = [];
  if (exp) {
    checks.push(exp < today
      ? { text: `Background check expired ${formatDate(exp)}`, tone: 'danger' }
      : { text: 'Background', tone: 'ok' });
  }
  if (d.checks?.motorVehicleClearance) checks.push({ text: 'Can drive', tone: 'ok' });
  const address = d.address?.trim() ? d.address : null;
  return {
    summary: summaryParts.length ? summaryParts.join(' · ') : null,
    checks, phones: d.phones, emails: d.emails, address,
    empty: !summaryParts.length && !checks.length && !d.phones.length && !d.emails.length && !address,
  };
}

// One line pair per entry in the Activities section. Current entries first, then the rest, each in the server's
// newest-first order. title: "Facilitator · Junior youth group, Clover Farm"; detail: study item, its title and dates.
type ActivityLine = { key: string; icon: string; title: string; detail: string };
// The one-line Activities summary shown before the list is opened: "3 current · 2 past" (owner, #367: symmetric, in place
// of "Facilitating 1 · Participating 2 · 2 past"). The counts are unchanged, entries as before: current adds facilitating
// and participating (the chips still show which). A part that is 0 is left out.
export const NO_ACTIVITIES_TEXT = 'None in the activity lists read here';

export function activitySummary(participation: Participation[]): string {
  // The closed line reads "ACTIVITIES (none)" (owner, 2026-12-12); NO_ACTIVITIES_TEXT is said inside when opened.
  if (participation.length === 0) return 'none';
  const current = participation.filter(p => p.current);
  const past = participation.length - current.length;
  return [current.length ? `${current.length} current` : null, past ? `${past} past` : null].filter(Boolean).join(' · ');
}

// "(completed)" after the dates: a participant's own completion (personCompleted), or for a facilitator the
// item's. "(did not complete)" only once the item itself is completed: while it goes on, they still may (coordinator,
// 2026-12-12). Nothing when unknown or not finished, and nothing without a study item: there's nothing to complete
// (owner's example, coordinator 2026-12-12).
function completionNote(p: Participation): string | null {
  if (!p.studyItem) return null;
  if (p.role === 'FACILITATOR') return p.completed ? '(completed)' : null;
  return p.personCompleted === true ? '(completed)' : p.personCompleted === false && p.completed ? '(did not complete)' : null;
}
// The dates of an entry, one wording for the Full list and the course chips: "2026-09-08 → now", "2025-09-07 →
// 2026-06-30"; with no start date for the item but one for the activity, "class started 2026-07-13" (group, study
// circle by type; owner's example, coordinator 2026-12-12); with neither, "no start date in SRP" (as under Also in
// SRP); and when it ended. Null with none.
const ACTIVITY_NOUNS: Record<string, string> = { cc: 'class', jyg: 'group', sc: 'study circle' };
function datesText(p: Participation): string | null {
  if (!p.startDate && !p.endDate && !p.current) return null;
  if (!p.startDate) {
    const started = p.activityStartDate ? `${ACTIVITY_NOUNS[p.activityType] ?? 'activity'} started ${p.activityStartDate}` : NO_START_DATE;
    return p.current || !p.endDate ? started : `${started}, ended ${p.endDate}`;
  }
  return `${p.startDate} → ${p.current ? 'now' : p.endDate ?? '?'}`;
}
const withCompletion = (p: Participation) => { const dates = datesText(p); return dates && [dates, completionNote(p)].filter(Boolean).join(' '); };

export function activityLines(participation: Participation[]): ActivityLine[] {
  const ordered = [...participation.filter(p => p.current), ...participation.filter(p => !p.current)];
  return ordered.map((p, i) => {
    const facilitator = p.role === 'FACILITATOR';
    const what = [ACTIVITY_TYPES[p.activityType] ?? p.activityType, p.heldAt].filter(Boolean).join(', ');
    return {
      key: `${p.activityId}:${p.role}:${p.studyItem ?? ''}:${i}`,
      icon: facilitator ? FACILITATES.icon : PARTICIPATES.icon,
      title: `${facilitator ? 'Facilitator' : 'Participant'} · ${what}`,
      // The title only when it says more than the item's name ("Grade 1 · Grade 1").
      detail: [p.studyItem, p.studyItemTitle !== p.studyItem ? p.studyItemTitle : null, withCompletion(p)].filter(Boolean).join(' · '),
    };
  });
}

// ---- Hidden people ----

// "Hidden by Ben Okafor on 2026-11-23: moved away"; the hider and the reason are left out when unknown.
// at: the nucleus, when not said by the page ("Hidden from Cedar Walk by …").
export function hideNote(h: PersonHide, at?: string): string {
  const by = h.hiddenBy ? ` by ${individualDisplayName(h.hiddenBy)}` : '';
  return `Hidden${at ? ` from ${at}` : ''}${by} on ${h.hiddenAt.slice(0, 10)}${h.reason ? `: ${h.reason}` : ''}`;
}

// Shown when hiding someone who holds roles here: hiding keeps them. Null when they hold none.
export function hideRolesLine(name: string, roles: string[]): string | null {
  if (roles.length === 0) return null;
  const parts = sortRoles(roles).map(r => { const { label, icon } = roleLabel(r); return icon ? `${label} ${icon}` : label; });
  return `${name} is ${parts.join(', ')} here; hiding keeps the ${roles.length === 1 ? 'role' : 'roles'}.`;
}

// Layout A of the institute course view (owner, 2026-11-23): per activity type (study circles, children's
// classes, junior youth groups), one chip per study item (book, grade, text) the person has an entry for, drawn
// from participation until cluster-notebook exposes SRP's per-person course record. An activity with no study
// item gets one chip named for where it is held. Chips are in natural order.
// state (owner, 2026-11-23), first that applies: facilitating (facilitating it now), current (taking part now),
// done (completed it, or facilitated it), notCompleted (SRP says they never completed it), ended (took part,
// SRP doesn't say whether they completed). Participation.completed is the item's own completion, not the
// person's, so it never makes a chip done.
// label: SRP's short name, without the "B" on books (the row already says Study circles): "3 (G1)", "G1", "BC".
export type ChipState = 'facilitating' | 'current' | 'done' | 'notCompleted' | 'ended';
type CourseChip = { key: string; label: string; title: string | null; state: ChipState; facilitated: boolean; lines: string[] };
type CourseGroup = { type: string; label: string; chips: CourseChip[] };
const GROUP_ORDER = ['sc', 'cc', 'jyg'];
const GROUP_LABELS: Record<string, string> = { sc: 'Study circles', cc: "Children's classes", jyg: 'Junior youth groups' };
export function courseGroups(participation: Participation[]): CourseGroup[] {
  const groups = new Map<string, Map<string, Participation[]>>();
  for (const p of participation) {
    const key = p.studyItem ?? `activity:${p.activityId}`;
    const g = groups.get(p.activityType) ?? new Map<string, Participation[]>();
    g.set(key, [...(g.get(key) ?? []), p]);
    groups.set(p.activityType, g);
  }
  const typeRank = (t: string) => (GROUP_ORDER.includes(t) ? GROUP_ORDER.indexOf(t) : GROUP_ORDER.length);
  return [...groups.entries()]
    .sort(([a], [b]) => typeRank(a) - typeRank(b) || a.localeCompare(b))
    .map(([type, items]) => ({
      type,
      label: GROUP_LABELS[type] ?? ACTIVITY_TYPES[type] ?? type,
      chips: [...items.entries()].map(([key, entries]) => courseChip(key, entries))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
    }));
}
function courseChip(key: string, entries: Participation[]): CourseChip {
  const studied = entries.filter(p => p.role === 'PARTICIPANT');
  const facilitated = entries.some(p => p.role === 'FACILITATOR');
  const state: ChipState = entries.some(p => p.role === 'FACILITATOR' && p.current) ? 'facilitating'
    : studied.some(p => p.current) ? 'current'
    : facilitated || studied.some(p => p.personCompleted === true) ? 'done'
    : studied.every(p => p.personCompleted === false) ? 'notCompleted' : 'ended';
  const first = entries[0];
  const short = entries.find(p => p.studyItemShortName)?.studyItemShortName;
  const label = short ? (first.activityType === 'sc' ? short.replace(/^B(?=\d)/, '') : short)
    : first.studyItem ?? first.heldAt ?? ACTIVITY_TYPES[first.activityType] ?? first.activityType;
  const lines = entries.map(p => {
    return [p.role === 'FACILITATOR' ? 'Facilitated' : 'Took part', p.heldAt, withCompletion(p)]
      .filter(Boolean).join(' · ');
  });
  return {
    key, label, title: first.studyItem ? (entries.find(p => p.studyItemTitle)?.studyItemTitle ?? first.studyItem) : null,
    state, facilitated, lines,
  };
}

// After a hide or unhide succeeds: mark the person hidden (or not) from the row /api/hide returned, at once, so the
// name leaves or returns as the panel closes rather than when the re-read lands (#358). Only the hide fields are
// taken: the listed row keeps the rest, such as the child nucleus it belongs to on a parent page.
export function applyHide(rows: PersonRow[], person: PersonRow): PersonRow[] {
  return rows.map(r => (r.id === person.id ? { ...r, hidden: person.hidden, hide: person.hide } : r));
}
