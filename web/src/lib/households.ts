import type { AgeCategory, Household, HouseholdMember, HouseholdSrpState, LeavingHousehold, NucleusPerson } from './clusterNotebook';
import type { WaitingPerson } from './clusterNotebook/households';
import type { PersonName } from './clusterNotebook/types';
import { individualDisplayName } from './personName';

// Pure helpers for the Families card and the move warning. Browser-safe: types only from clusterNotebook.

type FamilyMember = {
  id: string; name: string; inSrp: boolean; isContact: boolean;
  familyName: string; firstName: string; // the person's own names, for sorting candidates
  ageCategory?: AgeCategory | null; // from the nucleus's people, when known: the pickers show it (#201)
};
export type FamilyEntry = {
  key: string; title: string; address: string | null; size: number; members: FamilyMember[]; hidden: number;
  familyName: string; firstName: string; // sort keys
  householdId: string | null; srpState: HouseholdSrpState | null; // null for a one-person entry
  srpProblem: string | null; // why SRP didn't take the change; null for a one-person entry
  srpWaitingReason: string | null; // what the family needs before SRP can take it (#280); null for a one-person entry
  srpWaitingPerson: WaitingPerson | null; srpWaitingMatch: WaitingPerson | null; // who it's about (#282)
  leaving?: LeavingHousehold[]; // who left it, or this person leaving theirs, until SRP has that (#489)
  nucleus?: string; // the nucleus the entry belongs to on a parent page (#189); edits use it
};
export type FamilySort = 'name' | 'address';

export function familyTitle(h: { size: number; contact: PersonName | null; members: PersonName[] }): string {
  // A one-person family is titled by that person: the contact, or the one member left when the contact is
  // hidden here (cluster-notebook 2026-11-28: hidden people leave size and members, a hidden contact is null).
  if (h.size === 1 && (h.contact || h.members.length === 1)) return individualDisplayName(h.contact ?? h.members[0]);
  const familyName = h.contact?.familyName?.trim() || h.members[0]?.familyName?.trim();
  return familyName ? `${familyName} household` : 'Household';
}

function toMember(m: HouseholdMember, isContact: boolean, ageCategory?: AgeCategory | null): FamilyMember {
  return {
    id: m.id, name: individualDisplayName(m), inSrp: m.inSrp, isContact, familyName: m.familyName ?? '', firstName: m.firstName ?? '',
    ...(ageCategory ? { ageCategory } : {}),
  };
}

// One entry per household plus one per visible household-less person. Members keep the backend's order
// (contact first). A person whose household wasn't selected (undefined) counts as household-less.
// `nucleus` on a household or person (read through a parent's group, #189) is carried onto its entry.
export function familyEntries(households: (Household & { nucleus?: { name: string } })[], people: (NucleusPerson & { nucleus?: { name: string } })[]): FamilyEntry[] {
  const ages = new Map(people.map((p) => [p.individual.id, p.ageCategory]));
  const entries: FamilyEntry[] = households.map((h) => ({
    key: h.id,
    householdId: h.id,
    srpState: h.srpState,
    srpProblem: h.srpProblem,
    srpWaitingReason: h.srpWaitingReason ?? null,
    srpWaitingPerson: h.srpWaitingPerson ?? null,
    srpWaitingMatch: h.srpWaitingMatch ?? null,
    title: familyTitle(h),
    address: h.address?.trim() || null,
    size: h.size,
    members: h.members.map((m) => toMember(m, m.id === h.contact?.id, ages.get(m.id))),
    hidden: h.size - h.members.length,
    familyName: (h.contact ?? h.members[0])?.familyName ?? '',
    firstName: (h.contact ?? h.members[0])?.firstName ?? '',
    ...(h.leaving?.length ? { leaving: h.leaving } : {}),
    ...(h.nucleus ? { nucleus: h.nucleus.name } : {}),
  }));
  // Families are residents only (owner, 2026-11-27): a role holder who lives elsewhere, such as a contact, gets no entry.
  // Confirmed with cluster-notebook 2026-11-27 (PR #70): namedHouseholds follows the same rule.
  for (const p of people) {
    if (p.hidden || !p.isResident || p.individual.household) continue;
    const m = toMember(p.individual, false, p.ageCategory);
    entries.push({ key: `person:${p.individual.id}`, title: m.name, address: p.address?.trim() || null, size: 1, members: [m], hidden: 0, householdId: null, srpState: null, srpProblem: null, srpWaitingReason: null, srpWaitingPerson: null, srpWaitingMatch: null,
      familyName: p.individual.familyName ?? '', firstName: p.individual.firstName ?? '',
      ...(p.leavingHousehold ? { leaving: [p.leavingHousehold] } : {}),
      ...(p.nucleus ? { nucleus: p.nucleus.name } : {}),
    });
  }
  return sortFamilies(entries, 'name');
}

const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });
const byName = (a: FamilyEntry, b: FamilyEntry) =>
  cmp(a.familyName, b.familyName) || cmp(a.firstName, b.firstName) || cmp(a.title, b.title);

// Street text first, then house number numerically; no leading number sorts by its whole text. Also Home's address
// matches (#203).
export function addressKey(address: string | null): { street: string; num: number } | null {
  const text = address?.trim();
  if (!text) return null;
  const m = /^\s*(\d+)[A-Za-z]?(?:\s*-\s*\d+[A-Za-z]?)?\s+(.*)$/.exec(text);
  return m ? { street: m[2].toLowerCase(), num: Number(m[1]) } : { street: text.toLowerCase(), num: 0 };
}

type Sortable = { address: string | null; familyName: string; firstName: string };

// Shared by entries and candidates; `compareByName` is the by-name comparator (with its own tiebreaks).
function sortBy<T extends Sortable>(items: T[], by: FamilySort, compareByName: (a: T, b: T) => number): T[] {
  if (by === 'name') return [...items].sort(compareByName);
  return [...items].sort((a, b) => {
    const ka = addressKey(a.address);
    const kb = addressKey(b.address);
    if (!ka || !kb) return ka ? -1 : kb ? 1 : compareByName(a, b);
    return cmp(ka.street, kb.street) || ka.num - kb.num || compareByName(a, b);
  });
}

export function sortFamilies(entries: FamilyEntry[], by: FamilySort): FamilyEntry[] {
  return sortBy(entries, by, byName);
}

// Matches a visible member's name or the family's address (owner, 2026-11-27: same search as the picker).
export function filterFamilies(entries: FamilyEntry[], query: string): FamilyEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((e) => e.members.some((m) => m.name.toLowerCase().includes(q)) || !!e.address?.toLowerCase().includes(q));
}

// The sort dropdown on the Families card and the picker (owner, 2026-11-27: a dropdown like the People card's, not buttons).
export const FAMILY_SORTS: readonly { key: FamilySort; label: string }[] = [
  { key: 'name', label: 'By family name' },
  { key: 'address', label: 'By address' },
];

// The line under the Families list, worded like the People card's count.
export function familiesCountLabel(shown: number, total: number): string {
  const noun = total === 1 ? 'family' : 'families';
  return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
}

export function sizeText(n: number): string {
  return n === 1 ? '1 person' : `${n} people`;
}

export function hiddenText(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? "and 1 other you can't see" : `and ${n} others you can't see`;
}

export type HouseholdMove = { others: string[]; hidden: number; total: number };

export function householdMove(h: Household | null | undefined, movingId: string): HouseholdMove | null {
  if (!h || h.size <= 1) return null;
  return {
    others: h.members.filter((m) => m.id !== movingId).map(individualDisplayName),
    hidden: h.size - h.members.length,
    total: h.size,
  };
}

export function srpBadge(state: HouseholdSrpState | null): string | null {
  if (state === 'WAITING') return 'Not in SRP yet';
  if (state === 'LOCAL_ONLY') return 'Only in Nucleus Assistant';
  return null;
}

const SRP_PROBLEM_TEXT: Record<string, string> = {
  SRP_CONFLICT: 'Changed in SRP since we last looked.',
  OTHER_HOUSEHOLD_CONTACT: 'SRP refused: someone here is the contact of another SRP household.',
  PLACE_MISMATCH: "SRP refused: the members aren't all at the same place in SRP.",
  OUTSIDE_WRITABLE_SCOPE: "SRP refused: we aren't allowed to change this family in SRP.",
  MEMBER_NOT_IN_SRP: "SRP refused: someone here isn't in SRP yet.",
  STATE_CHANGED: "Sending to SRP didn't finish. Try again.",
  NOT_CONVERGED: "Sending to SRP didn't finish. Try again.",
  // cluster-notebook #241/#242: someone new in the family may have reached SRP without an answer; never retried.
  OUTCOME_UNKNOWN: "SRP didn't answer, so this family may or may not be in SRP. Check SRP before trying again.",
};

// cluster-notebook #515 (#486): what is wrong, and what to do for those who may. Which member isn't known.
const BIRTHDATE_TEXT: Record<string, [string, string]> = {
  BIRTHDATE_MISMATCH: ['SRP holds two different birthdates for someone here.', 'Check the birthdates and enter them again, then send again.'],
  BIRTHDATE_DISPLAY_MISSING: ["SRP shows no birthdate for a member of this family we don't have here.", 'Enter it in SRP, then send again.'],
};

// Why SRP can't take the family yet, as the next step someone here can take (cluster-notebook #241/#242;
// coordinator 2026-12-03, #280). Nothing for PERSON_CREATE_OFF: adding people to SRP is a switch nobody here can turn.
const WAITING_TEXT: Record<string, string> = {
  CONTACT_HAS_NO_ADDRESS: 'Give the household contact an address so SRP can take this family.',
  NO_CONTACT: 'Choose a household contact.',
  PERSON_DETAILS_MISSING: 'Someone needs a first and family name, sex, birthdate and place before SRP can take this family.',
  POSSIBLE_DUPLICATE: "Someone with the same name is already in SRP. Check it isn't the same person.",
};

// The one note a family's row shows: SRP's problem (it wins), else what the family needs before SRP can take it, naming
// who it's about when cluster-notebook says (#282; coordinator 2026-12-03), with that person to edit.
export type HouseholdNote = { tone: 'problem' | 'next'; text: string; edit?: { id: string; name: string } };
export function householdNote(
  h: { srpProblem: string | null; srpWaitingReason: string | null; srpWaitingPerson: WaitingPerson | null; srpWaitingMatch: WaitingPerson | null },
  canAct: boolean,
): HouseholdNote | null {
  const problem = srpProblemText(h.srpProblem, canAct);
  if (problem) return { tone: 'problem', text: problem };
  const reason = h.srpWaitingReason;
  if (!reason || !Object.hasOwn(WAITING_TEXT, reason)) return null;
  const who = h.srpWaitingPerson, match = h.srpWaitingMatch;
  let text = WAITING_TEXT[reason];
  if (reason === 'POSSIBLE_DUPLICATE' && match) {
    text = `${match.name}${match.birthYear ? `, born ${match.birthYear},` : ''} is already in SRP. Check it isn't the same person.`;
  } else if (reason === 'PERSON_DETAILS_MISSING' && who) {
    text = `${who.name} needs a first and family name, sex, birthdate and place before SRP can take this family.`;
  }
  return who ? { tone: 'next', text, edit: { id: who.individualId, name: who.name } } : { tone: 'next', text };
}

export function srpProblemText(problem: string | null | undefined, canAct: boolean): string | null {
  if (problem == null) return null;
  if (Object.hasOwn(BIRTHDATE_TEXT, problem)) return BIRTHDATE_TEXT[problem].slice(0, canAct ? 2 : 1).join(' ');
  if (!canAct && (problem === 'STATE_CHANGED' || problem === 'NOT_CONVERGED')) return "Sending to SRP didn't finish.";
  if (Object.hasOwn(SRP_PROBLEM_TEXT, problem)) return SRP_PROBLEM_TEXT[problem];
  return canAct ? `SRP couldn't save this family (code ${problem}). Try again later.` : `SRP couldn't save this family (code ${problem}).`;
}

// The contact of a multi-person household can't be removed; they must be replaced first.
export function canRemoveMember(entry: FamilyEntry, memberId: string): boolean {
  if (entry.size <= 1) return true;
  return !entry.members.some((m) => m.id === memberId && m.isContact);
}

export type Candidate = {
  id: string; name: string; familyTitle: string | null; fromHouseholdId: string | null;
  familyName: string; firstName: string; address: string | null; ageCategory: AgeCategory | null;
  inSrp: boolean; // the SRP dot after the name in the picker (#371)
};

const byCandidateName = (a: Candidate, b: Candidate) =>
  cmp(a.familyName, b.familyName) || cmp(a.firstName, b.firstName) || cmp(a.name, b.name);

export function matchesCandidate(c: Candidate, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return c.name.toLowerCase().includes(q) || (c.address?.toLowerCase().includes(q) ?? false);
}

export function sortCandidates(candidates: Candidate[], by: FamilySort): Candidate[] {
  return sortBy(candidates, by, byCandidateName);
}

function candidatesFrom(entries: FamilyEntry[]): Candidate[] {
  return sortCandidates(entries.flatMap((e) => e.members.map((m) => ({
    id: m.id, name: m.name,
    familyTitle: e.householdId ? e.title : null,
    fromHouseholdId: e.householdId,
    familyName: m.familyName, firstName: m.firstName, address: e.address, ageCategory: m.ageCategory ?? null, inSrp: m.inSrp,
  }))), 'name');
}

// Everyone visible in the other entries, for adding to the target household.
export function addCandidates(entries: FamilyEntry[], targetKey: string): Candidate[] {
  return candidatesFrom(sameNucleus(entries, targetKey).filter((e) => e.key !== targetKey));
}

// Only one-person entries (no household yet), excluding the person starting the household.
export function startCandidates(entries: FamilyEntry[], personKey: string): Candidate[] {
  return candidatesFrom(sameNucleus(entries, personKey).filter((e) => e.householdId === null && e.key !== personKey));
}

// On a parent page (#189) a family takes people only from its own neighbourhood: a change is checked against that
// neighbourhood's rights, and a household shouldn't span neighbourhoods. One nucleus's list has no `nucleus` set.
function sameNucleus(entries: FamilyEntry[], key: string): FamilyEntry[] {
  const target = entries.find((e) => e.key === key)?.nucleus;
  return entries.filter((e) => e.nucleus === target);
}

// A family with no surname is titled just "Household"; "the Household" would read oddly, so word it without a name.
export function moveConfirmText(name: string, title: string | null): string {
  return title === 'Household' ? `Move ${name} from their current family?` : `Move ${name} from the ${title}?`;
}

export function inFamilyText(title: string): string {
  return title === 'Household' ? 'in another family' : `in the ${title}`;
}
