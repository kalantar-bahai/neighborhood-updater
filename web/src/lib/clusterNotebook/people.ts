import { request } from './request';
import { ARCHIVE_EFFECTS_SELECTION, ARCHIVE_SELECTION, type ArchiveEffects, type ArchivedIn, type PersonArchive } from './archive';
import { INDIVIDUAL_SELECTION, PERSON_SUMMARY_SELECTION, PLACE_SELECTION } from './types';
import type { Individual, PersonSummary, PlaceSummary } from './types';
import { CONTACT_HOUSEHOLD_SELECTION, HOUSEHOLD_FIELDS, HOUSEHOLD_PERSON_SELECTION, LEAVING_SELECTION, type LeavingHousehold } from './households';
import type { ContactHousehold } from './households';
import type { Household } from './households';
import type { AddressLocation } from './addresses';
import { CAUTION_SELECTION, type Caution } from './cautions';
import type { NucleusRef } from './group';
import type { AddressParts, DevotionalHost, PersonContact, PersonDetailsPatch, PersonFieldSync, PersonItem, Sex, StudyPlace } from '@kalantar-bahai/activity-ui';

// roles: those held on this nucleus itself (not at its Cluster or Locality). isResident: placed at this
// nucleus's Setting, and only ever true on a home nucleus.
export type AgeCategory = 'CHILD' | 'JUNIOR_YOUTH' | 'YOUTH' | 'ADULT';
export type DevotionalHostRole = 'HOST' | 'CO_HOST';
// Confirmed with cluster-notebook 2026-11-21 (phase B, deployed): participates / facilitates come from the roster of
// an activity that is not completed (facilitates: a current facilitator). participation is newest first and visible
// to anyone who can read the nucleus: one entry per study item (book, grade or text) the person was on, plus one per
// activity with no study item (studyItem null, the activity's own dates). SRP activities have no name; heldAt is
// the name of the activity's nucleus, Setting or Locality. activityType is cc, jyg or sc. Rosters are read with
// each locality read, not live.
type ActivityRole = 'PARTICIPANT' | 'FACILITATOR';
export interface Participation {
  activityId: string; activityType: string; heldAt: string | null; role: ActivityRole;
  studyItem: string | null; studyItemTitle: string | null;
  startDate: string | null; endDate: string | null; completed: boolean; current: boolean;
  // Confirmed with cluster-notebook 2026-11-23: studyItemShortName is SRP's short name ("B3 (G1)", "G1", "BC"),
  // null only when there is no study item. personCompleted is whether this participant completed it, null for
  // facilitators or when SRP records nothing. completed stays the item's (or activity's) own completion.
  studyItemShortName: string | null; personCompleted: boolean | null;
  // Confirmed with cluster-notebook 2026-12-06 (their #312): the activity's locality, and when that locality's rosters
  // were last read from SRP (null if never), to say how old the list is (#321).
  localityName: string | null; rostersReadAt: string | null;
  // The activity's own start date, for an item with none of its own (cluster-notebook, coordinator 2026-12-12).
  activityStartDate?: string | null;
  // Confirmed with cluster-notebook 2026-12-25 (live at their 6dfaf8d; na #606): how exact each date is, DAY, MONTH or
  // YEAR; null when the date is null or not read again yet (then the date is shown as it is).
  startDatePrecision?: DatePrecision | null; endDatePrecision?: DatePrecision | null; activityStartDatePrecision?: DatePrecision | null;
  // Confirmed with cluster-notebook 2026-12-25 (their #663, live at 74747ca): whether the activity is still open, to
  // tell someone who left a running circle from one that was suspended or ended.
  activityOpen?: boolean | null;
  // Confirmed with cluster-notebook 2026-12-26 (their #699/#700; na #619): the person's own dates on the activity, from
  // their latest period in this role, the same on each study-item row of it; null when not recorded (all before
  // 2026-12-26). *How: APP (exact) or SRP_READ (seen in a read that day, so approximate). startDate/endDate keep their
  // meaning (the item's or activity's).
  joinedOn?: string | null; joinedHow?: RosterDateSource | null; leftOn?: string | null; leftHow?: RosterDateSource | null;
  // Confirmed with cluster-notebook 2026-12-27 (their #708; na #623): the activity's own suspended state, true when its
  // SRP comment carries #suspended (a circle stopped without the tag reads false), so the history reads "(suspended)" as
  // tutor-tracker does (activity-ui #50/#52).
  suspended?: boolean;
}
// hide is null unless the person is hidden AND the caller can edit the nucleus.
export interface PersonHide { hiddenAt: string; hiddenBy: PersonSummary | null; reason: string | null }
export interface NucleusPerson {
  individual: PersonSummary & { household?: Household | null }; address: string | null; roles: string[]; isResident: boolean;
  ageCategory: AgeCategory | null; devotionalHost: DevotionalHostRole | null;
  // Confirmed with cluster-notebook 2026-11-27 (#66): inSpaces = named on a live record of any of this nucleus's
  // spaces, archived spaces included.
  participates: boolean; inSpaces: boolean; facilitates: boolean; participation: Participation[];
  hidden: boolean; hide: PersonHide | null;
  addressParts?: AddressParts | null;
  // Confirmed with cluster-notebook 2026-12-02 (their #190): the caution's warning, for a ⚠ in lists; null when none.
  cautionWarning?: string | null;
  leavingHousehold?: LeavingHousehold | null;
}
const PARTICIPATION_SELECTION = 'activityId activityType heldAt role studyItem studyItemTitle startDate endDate completed current studyItemShortName personCompleted localityName rostersReadAt activityStartDate startDatePrecision endDatePrecision activityStartDatePrecision activityOpen joinedOn joinedHow leftOn leftHow suspended';

// Everyone placed in the cluster containing nucleusName (needs WRITE on the nucleus; a reader
// gets []), ordered by family then first name -- confirmed with cluster-notebook 2026-11-18. Never
// notebook-wide. `search` is optional token matching across name fields; `limit` caps the result.
// Each result carries their household (null when none) so a move in can warn who comes along.
// Confirmed with cluster-notebook 2026-12-01 (their #163): ageCategory and address for the pickers' two lines (#201).
// address is null unless the caller may edit that person (or none is recorded); both are null on any other list.
export type FoundPerson = PersonSummary & { household?: Household | null; ageCategory?: AgeCategory | null; address?: string | null };
// A place has no nucleus to give, so it is asked by its own id, for the same cluster-wide search (#496).
// forCircle (cluster-notebook #639, #593): a place search from the activity screens. cn then fills ageCategory for
// someone the caller may start a circle with there or put on one; without it (the gathering picker, owner's decision)
// only name and place. Sent only by placeId: a nucleus search keeps its own rule.
export async function searchIndividuals(at: string | { place: string }, search?: string, limit?: number, opts: { forCircle?: boolean } = {}): Promise<FoundPerson[]> {
  const key = typeof at === 'string' ? 'nucleusName' : 'placeId';
  const forCircle = typeof at !== 'string' && opts.forCircle === true;
  const query = `
    query SearchIndividuals($${key}: String!, $search: String, $limit: Int${forCircle ? ', $forCircle: Boolean' : ''}) {
      individuals(${key}: $${key}, search: $search, limit: $limit${forCircle ? ', forCircle: $forCircle' : ''}) { ${PERSON_SUMMARY_SELECTION} ageCategory address household { ${HOUSEHOLD_FIELDS} } }
    }
  `;
  const variables = { [key]: typeof at === 'string' ? at : at.place, search: search ?? null, limit: limit ?? null, ...(forCircle ? { forCircle: true } : {}) };
  const data = await request<{ individuals: FoundPerson[] }>(query, variables);
  return data.individuals;
}

export const NUCLEUS_PERSON_SELECTION = `individual { ${HOUSEHOLD_PERSON_SELECTION} } address addressParts { number street streetKey building buildingKey unit } cautionWarning leavingHousehold ${LEAVING_SELECTION} roles isResident ageCategory devotionalHost participates inSpaces facilitates participation { ${PARTICIPATION_SELECTION} } hidden hide { hiddenAt reason hiddenBy { ${PERSON_SUMMARY_SELECTION} } }`;

// Everyone connected to the nucleus: role holders here, plus residents on a home nucleus.
// Includes hidden people (flagged `hidden`); `hide` is only filled for callers who can edit.
// null when the nucleus isn't found.
export async function getNucleusPeople(nucleusName: string): Promise<NucleusPerson[] | null> {
  const query = `
    query GetNucleusPeople($name: String!) {
      nucleus(name: $name) { people(includeHidden: true) { ${NUCLEUS_PERSON_SELECTION} } }
    }
  `;
  const data = await request<{ nucleus: { people: NucleusPerson[] } | null }>(query, { name: nucleusName });
  return data.nucleus?.people ?? null;
}

interface PersonChecks { backgroundCheckExpiration: string | null; motorVehicleClearance: boolean | null }
// Confirmed with cluster-notebook 2026-11-29 (person edit, their #140): what SRP holds as far as we know.
// birthdateIsEstimated is null when unknown (read from SRP); an estimated birthdate is 1 January of its year.
export interface PersonValues {
  firstName: string | null; familyName: string | null; sex: Sex | null;
  birthdate: string | null; birthdateIsEstimated: boolean | null;
  address: string | null; phones: string[]; emails: string[]; devotionalHost: DevotionalHost;
}
// address, phones and emails are our values and may be ahead of `srp`. srp is null when the person isn't in
// SRP. fieldSync is the latest state per field; a field sent cleanly is left out.
export interface PersonDetails extends PersonValues {
  // ageCategory: filled in when adding an entry by year (confirmed with cluster-notebook 2026-12-02, their #206).
  // household: to pick a new contact before archiving them (owner's Q172).
  individual: PersonSummary & { ageCategory?: AgeCategory | null; household?: ContactHousehold | null }; estimatedAge: number | null; isRegistered: boolean | null; registrationDate: string | null;
  srpComments: string | null; checks: PersonChecks | null;
  canEdit: boolean; srp: PersonValues | null; fieldSync: PersonFieldSync[];
  // Stage 4: what was recognised in the address, and where it is (the latest recorded for that building or street
  // and number; null when none). Confirmed with cluster-notebook 2026-12-02 (their #181, #183).
  addressParts?: AddressParts | null; location?: AddressLocation | null;
  // Confirmed with cluster-notebook 2026-12-02 (their #177): only items that apply to the person and that the caller
  // may see, live definitions only, in admin order.
  items: PersonItem[];
  // Confirmed with cluster-notebook 2026-12-02 (stage 3): in order; empty when canEditContacts is false. Who may
  // see and edit them is fixed: anyone who may edit the person, and an Administrator or CSO always.
  contacts: PersonContact[]; canEditContacts: boolean;
  // Stage 5 (cluster-notebook #190): null when none is set. canEditCaution: may set one (an Administrator or CSO).
  caution?: Caution | null; canEditCaution?: boolean;
  // The person's nucleus, for a link from Home's search (#220); null when they're in none.
  homeNucleus?: NucleusRef | null;
  // Confirmed with cluster-notebook 2026-12-12 (their #435): each open hide the caller could see on that nucleus's
  // People card, and every live nucleus where they hold a role the caller may read (roles never empty; changeable
  // the ones the caller may assign or end). A nucleus not in rolesAt holds no role of theirs.
  hides?: (PersonHide & { nucleus: NucleusRef })[];
  rolesAt?: { nucleus: NucleusRef; roles: string[]; changeable: string[] }[];
  // Confirmed with cluster-notebook 2026-12-02 (their #188): SRP's comment in pieces; definitionId null for text not
  // converted to an item. Null unless the caller is an Administrator or CSO of the cluster (so is srpComments).
  comment?: { segments: { text: string; definitionId: string | null }[] } | null;
  // Confirmed with cluster-notebook 2026-12-08 (their #392, owner's Q172): archivedAt is null while active; archivedIn
  // says whether SRP has archived them too; canArchive (an Administrator or CSO of the person's cluster) covers both
  // archive and unarchive. Only those may read an archived person at all.
  archivedAt?: string | null; archivedIn?: ArchivedIn | null; canArchive?: boolean;
  // Confirmed with cluster-notebook 2026-12-11 (#362): the open archive request, else the latest; and what archiving
  // them would change. Both only for canArchive callers (else null).
  archive?: PersonArchive | null; archiveEffects?: ArchiveEffects | null;
  // Confirmed with cluster-notebook 2026-12-12 (their #431, Q191): whether the user may move them somewhere; the nuclei
  // where the user may hide them, or end their hide; and why they may not be deleted now (null: they may).
  canMove?: boolean; hideAt?: NucleusRef[]; unhideAt?: NucleusRef[]; deleteRefusal?: string | null;
  // Notes (Q194; confirmed with cluster-notebook 2026-12-12): how many this caller may see, and whether they may add one.
  noteCount?: number; canAddNote?: boolean;
  // Confirmed with cluster-notebook 2026-12-24 (their #628): true when the form is a tutor's, adding someone where they
  // tutor (always sent; Boolean! on every PersonDetails). The person editor then asks for a place and offers no address
  // help or note.
  addsAsTutor?: boolean;
  // Confirmed with cluster-notebook 2026-12-12 (#367): their saved activities, built by the same code as
  // NucleusPerson.participation (same entries, order and read dates), so the popup shows what the People card shows.
  participation?: Participation[];
  // They left a household here and SRP doesn't have that yet (#489).
  leavingHousehold?: LeavingHousehold | null;
}
const PERSON_VALUES_SELECTION = 'firstName familyName sex birthdate birthdateIsEstimated address phones emails devotionalHost';
const PERSON_DETAILS_SELECTION = `
        individual { ${PERSON_SUMMARY_SELECTION} ageCategory ${CONTACT_HOUSEHOLD_SELECTION} } estimatedAge isRegistered registrationDate srpComments
        checks { backgroundCheckExpiration motorVehicleClearance }
        ${PERSON_VALUES_SELECTION} canEdit srp { ${PERSON_VALUES_SELECTION} } fieldSync { field definitionId status code requestedAt }
        leavingHousehold ${LEAVING_SELECTION}
        addressParts { number street streetKey building buildingKey unit } location { lat lng accuracy recordedAt }
        items { definitionId name kind value values options { key label } canEdit entries { year program name session ageCategory } display }
        contacts { id relationship name phone email } canEditContacts
        caution { ${CAUTION_SELECTION} } canEditCaution
        homeNucleus { id name }
        comment { segments { text definitionId } }
        participation { ${PARTICIPATION_SELECTION} }
        canMove hideAt { id name } unhideAt { id name } deleteRefusal noteCount canAddNote addsAsTutor
        hides { nucleus { id name } hiddenAt hiddenBy { ${PERSON_SUMMARY_SELECTION} } reason } rolesAt { nucleus { id name } roles changeable }
        archivedAt archivedIn canArchive archive { ${ARCHIVE_SELECTION} } archiveEffects { ${ARCHIVE_EFFECTS_SELECTION} }`;

// Confirmed with cluster-notebook 2026-11-20 (PR #46): null means not permitted, unknown nucleus, or the
// person isn't one of that nucleus's people. `checks` is null unless the caller has tier 2.
export async function getPersonDetails(individualId: string, nucleusName: string | null): Promise<PersonDetails | null> {
  // Confirmed with cluster-notebook 2026-11-24: with no nucleusName, an Administrator or a CSO of the person's
  // cluster may read the details. With a nucleus we send the original `String!` query unchanged, so the People
  // card works whether or not cluster-notebook's nullable change is deployed; only the no-nucleus case needs it.
  const body = `${PERSON_DETAILS_SELECTION}
      }
    }
  `;
  const query = nucleusName === null
    ? `
    query GetPersonDetails($individualId: String!) {
      personDetails(individualId: $individualId) {${body}`
    : `
    query GetPersonDetails($individualId: String!, $nucleusName: String!) {
      personDetails(individualId: $individualId, nucleusName: $nucleusName) {${body}`;
  const variables = nucleusName === null ? { individualId } : { individualId, nucleusName };
  const data = await request<{ personDetails: PersonDetails | null }>(query, variables);
  return data.personDetails;
}

// One save of a person's basic details (absent = unchanged, null = clear). Confirmed with cluster-notebook
// 2026-11-29: refusals come back coded (FIRST_NAME_REQUIRED, ADDRESS_REQUIRED, ...); sending the same patch
// twice is harmless (the second changes nothing). The nucleus is given by id here, unlike personDetails.
// Confirmed with cluster-notebook 2026-12-02 (#220): nucleusId may be left out (a person opened from Home's search);
// the rule is the same, canEdit. With a nucleus we send the original `String!` mutation unchanged, so saving works
// whether or not that change is deployed; only the no-nucleus case needs it.
// moveTo (Q191 part C; confirmed with cluster-notebook 2026-12-12, their #433): a Location.id to move them to in the same
// save, the whole household, all or nothing (a refused move leaves the details unsaved too). Refusals: LOCATION_NOT_FOUND,
// NOT_A_PLACE, OTHER_CLUSTER, FORBIDDEN, and the save's own.
export async function updatePersonDetails(individualId: string, nucleusId: string | null, patch: PersonDetailsPatch, moveTo: string | null = null): Promise<PersonDetails> {
  const decl = ['$individualId: String!', ...(nucleusId === null ? [] : ['$nucleusId: String!']), '$patch: PersonDetailsPatch!', ...(moveTo ? ['$moveTo: String'] : [])];
  const args = ['individualId: $individualId', ...(nucleusId === null ? [] : ['nucleusId: $nucleusId']), 'patch: $patch', ...(moveTo ? ['moveTo: $moveTo'] : [])];
  const mutation = `
    mutation UpdatePersonDetails(${decl.join(', ')}) {
      updatePersonDetails(${args.join(', ')}) {${PERSON_DETAILS_SELECTION}
      }
    }
  `;
  const variables = { individualId, ...(nucleusId === null ? {} : { nucleusId }), patch, ...(moveTo ? { moveTo } : {}) };
  const data = await request<{ updatePersonDetails: PersonDetails }>(mutation, variables);
  return data.updatePersonDetails;
}

// A nucleus's id, or null when not found.
export async function getNucleusId(nucleusName: string): Promise<string | null> {
  const query = `
    query GetNucleusId($name: String!) {
      nucleus(name: $name) { id }
    }
  `;
  const data = await request<{ nucleus: { id: string } | null }>(query, { name: nucleusName });
  return data.nucleus?.id ?? null;
}

// Confirmed with cluster-notebook 2026-11-19: one result per person. `individual` is null for
// NOT_FOUND, OTHER_CLUSTER and FORBIDDEN (privacy); `code` is null when moved. Whole-call refusals
// (FORBIDDEN, LOCATION_NOT_FOUND, NOT_A_PLACE) come back as GraphQL errors.
export interface MoveResult { individual: PersonSummary | null; moved: boolean; code: string | null }

export async function moveIndividuals(individualIds: string[], locationId: string, withHousehold: boolean): Promise<MoveResult[]> {
  const mutation = `
    mutation MoveIndividuals($individualIds: [String!]!, $locationId: String!, $withHousehold: Boolean) {
      moveIndividuals(individualIds: $individualIds, locationId: $locationId, withHousehold: $withHousehold) {
        individual { ${PERSON_SUMMARY_SELECTION} } moved code
      }
    }
  `;
  const data = await request<{ moveIndividuals: MoveResult[] }>(mutation, { individualIds, locationId, withHousehold });
  return data.moveIndividuals;
}

// Where a nucleus is, and where "move out" goes. null when not found.
// Users must be able to move a person out of a neighbourhood (owner, 2026-11-29). cluster-notebook
// works out the destination (`moveOutPlace`, their #114), so it is there for someone who can read
// this nucleus but not its parent.
export interface MoveContext {
  location: PlaceSummary | null; moveOutPlace: PlaceSummary | null;
  isHome: boolean; inSrp: boolean; srpPlace: PlaceSummary | null;
}

export async function getMoveContext(nucleusName: string): Promise<MoveContext | null> {
  const query = `
    query GetMoveContext($name: String!) {
      nucleus(name: $name) {
        location { ${PLACE_SELECTION} }
        moveOutPlace { ${PLACE_SELECTION} }
        isHome inSrp srpPlace { ${PLACE_SELECTION} }
      }
    }
  `;
  const data = await request<{ nucleus: MoveContext | null }>(query, { name: nucleusName });
  return data.nucleus;
}

// `role` is a fully open string on cluster-notebook's side (no fixed enum) --
// "accompanier"/"protagonist"/"abm-assistant" today, anything else works the same way.
export async function getNucleusWorkers(nucleusName: string, role: string, includeHidden = false): Promise<Individual[]> {
  const query = `
    query GetNucleusWorkers($name: String!, $role: String!, $includeHidden: Boolean) {
      nucleus(name: $name) { workers(role: $role, includeHidden: $includeHidden) { ${INDIVIDUAL_SELECTION} } }
    }
  `;
  const data = await request<{ nucleus: { workers: Individual[] } | null }>(query, { name: nucleusName, role, includeHidden });
  return data.nucleus?.workers ?? [];
}

// Full-list replace, same pattern as updateNucleus -- personIds is the complete
// ordered list for this (nucleus, role) pair, not an incremental add/remove.
// Note the mutation argument is `includesHidden` (the queries say `includeHidden`): pass true when
// personIds contains hidden people, so they aren't dropped from the role.
export async function updateNucleusWorkers(nucleusName: string, role: string, personIds: string[], includesHidden = false): Promise<Individual[]> {
  const mutation = `
    mutation UpdateNucleusWorkers($name: String!, $role: String!, $personIds: [String!]!, $includesHidden: Boolean) {
      updateNucleusWorkers(nucleusName: $name, role: $role, personIds: $personIds, includesHidden: $includesHidden) {
        workers(role: $role, includeHidden: $includesHidden) { ${INDIVIDUAL_SELECTION} }
      }
    }
  `;
  const data = await request<{ updateNucleusWorkers: { workers: Individual[] } | null }>(mutation, { name: nucleusName, role, personIds, includesHidden });
  if (data.updateNucleusWorkers === null) {
    throw new Error(`cluster-notebook has no nucleus named "${nucleusName}" — workers not saved`);
  }
  return data.updateNucleusWorkers.workers;
}

// Hide / unhide a person at one nucleus (FORBIDDEN unless the caller can edit it; coded error
// NOT_AT_NUCLEUS when the person isn't connected there). null when the nucleus isn't found.
export async function hideIndividual(individualId: string, nucleusName: string, reason: string | null): Promise<NucleusPerson | null> {
  const mutation = `
    mutation HideIndividual($individualId: String!, $nucleusName: String!, $reason: String) {
      hideIndividual(individualId: $individualId, nucleusName: $nucleusName, reason: $reason) { ${NUCLEUS_PERSON_SELECTION} }
    }
  `;
  const data = await request<{ hideIndividual: NucleusPerson | null }>(mutation, { individualId, nucleusName, reason });
  return data.hideIndividual;
}

export async function unhideIndividual(individualId: string, nucleusName: string): Promise<NucleusPerson | null> {
  const mutation = `
    mutation UnhideIndividual($individualId: String!, $nucleusName: String!) {
      unhideIndividual(individualId: $individualId, nucleusName: $nucleusName) { ${NUCLEUS_PERSON_SELECTION} }
    }
  `;
  const data = await request<{ unhideIndividual: NucleusPerson | null }>(mutation, { individualId, nucleusName });
  return data.unhideIndividual;
}

// Home's person search (#220). Confirmed with cluster-notebook 2026-12-02: every word typed must appear in the first
// name, family name or nickname, ignoring case and accents; ordered by family name, then first name; only people the
// caller may open (hidden people included); limit 1-50, `more` when there are more; under 2 characters, nothing.
// Confirmed with cluster-notebook 2026-12-08 (their #396, owner's Q174): includeArchived adds archived people, for an
// Administrator or CSO of each one's cluster only (ignored, per person, for anyone else); archivedAt marks them.
export interface PersonMatch { individual: PersonSummary & { household?: { size: number } | null; archivedAt?: string | null }; homeNucleus: NucleusRef | null }
export async function findPeople(search: string, limit: number, includeArchived = false): Promise<{ people: PersonMatch[]; more: boolean }> {
  const query = `
    query FindPeople($search: String!, $limit: Int${includeArchived ? ', $includeArchived: Boolean' : ''}) {
      findPeople(search: $search, limit: $limit${includeArchived ? ', includeArchived: $includeArchived' : ''}) { people { individual { ${PERSON_SUMMARY_SELECTION} household { size } archivedAt } homeNucleus { id name } } more }
    }
  `;
  const vars = { search, limit, ...(includeArchived ? { includeArchived } : {}) };
  return (await request<{ findPeople: { people: PersonMatch[]; more: boolean } }>(query, vars)).findPeople;
}

// The check's types are activity-ui's (#31, moved from here); the GraphQL below stays the app's.
import type { DatePrecision, PersonSrpActivities } from '@kalantar-bahai/activity-ui';
import type { RosterDateSource } from '@kalantar-bahai/activity-ui';
export type { RosterDateSource };
import { sectionName, type SrpRecordSection } from '../srpSections';
export type { PersonSrpActivities, SrpActivitiesStatus, SrpActivityEntry, SrpActivityItem, SrpBookRecord } from '@kalantar-bahai/activity-ui';
// Confirmed with cluster-notebook 2026-12-26 (their #689; na #613): unreadableRecords, the records the check set aside.
// count for whoever may see the check; records for Administrators and a CSO of the person's cluster, else null. Null
// for a check from before it. Its records are srpUnreadableRecords' type, said here as activity-ui's: the section in
// words, the label from studyItem, listName left out.
type CnCheck = Omit<PersonSrpActivities, 'unreadableRecords'> & {
  unreadableRecords?: { count: number; records: { section: SrpRecordSection; listName: string | null; reason: string; studyItem: string | null }[] | null } | null;
};
export function checkFromCn(c: CnCheck): PersonSrpActivities {
  const u = c.unreadableRecords;
  return { ...c, unreadableRecords: u ? { count: u.count, records: u.records?.map(r => ({ section: sectionName(r.section), label: r.studyItem, reason: r.reason })) ?? null } : u };
}
// waitingFor: SRP_DAILY_LIMIT on a PENDING check the day's searches hold back (confirmed with cluster-notebook 2026-12-30, #792).
const SRP_ACTIVITIES_SELECTION = 'status requestedAt startedAt checkedAt error errorDetail retryAfter waitingFor unreadableRecords { count records { section listName reason studyItem } } entries { activityId type locality notReadHere notOnOurRoster rostersReadAt items { title role completed startDate completedDate completedDatePrecision } } books { activityType studyItem title role completed completedDate completedDatePrecision linked }';

export async function checkSrpActivities(individualId: string): Promise<PersonSrpActivities> {
  const query = `
    mutation CheckSrpActivities($individualId: String!) {
      checkSrpActivities(individualId: $individualId) { ${SRP_ACTIVITIES_SELECTION} }
    }
  `;
  return checkFromCn((await request<{ checkSrpActivities: CnCheck }>(query, { individualId })).checkSrpActivities);
}

// The latest check, read only: never starts one (#368). The app asks once (checkSrpActivities) and then polls with this,
// so a check that fails between polls is shown instead of queued again. Same permission as asking; null if none asked.
export async function getSrpActivities(individualId: string): Promise<PersonSrpActivities | null> {
  const query = `
    query PersonSrpActivities($individualId: String!) {
      personSrpActivities(individualId: $individualId) { ${SRP_ACTIVITIES_SELECTION} }
    }
  `;
  const c = (await request<{ personSrpActivities: CnCheck | null }>(query, { individualId })).personSrpActivities;
  return c && checkFromCn(c);
}

// Q191 part C (confirmed with cluster-notebook 2026-12-12, their #433): which nucleus an address typed for this person
// belongs to, from what we hold only (no outside service): a recorded location, else people at the same building, else
// the same street, when all are at one nucleus. Only people whose addresses the user may edit count. Null when there's
// nothing to suggest or it's unsure. FORBIDDEN unless the user may edit the person.
export type AddressSuggestionSource = 'LOCATION' | 'BUILDING' | 'STREET';
export interface AddressNucleusSuggestion { nucleus: NucleusRef; source: AddressSuggestionSource; building: string | null; street: string | null }
export async function suggestNucleusForAddress(who: { individualId: string } | { cluster: string }, address: string): Promise<AddressNucleusSuggestion | null> {
  // For someone not made yet, by cluster (Add person; confirmed with cluster-notebook 2026-12-12).
  const [arg, decl] = 'cluster' in who ? ['cluster', '$cluster: String!'] : ['individualId', '$individualId: String!'];
  const query = `
    query SuggestNucleusForAddress(${decl}, $address: String!) {
      suggestNucleusForAddress(${arg}: $${arg}, address: $address) { nucleus { id name } source building street }
    }
  `;
  return (await request<{ suggestNucleusForAddress: AddressNucleusSuggestion | null }>(query, { ...who, address })).suggestNucleusForAddress;
}

// Add person (coordinator 2026-12-12; confirmed with cluster-notebook the same day). newPersonTemplate: a PersonDetails
// for someone not made yet (id "", values empty), with the items the caller may set in that cluster and canMove when
// they may place the person. FORBIDDEN unless they may create an individual there; NOT_FOUND for an unknown cluster.
export async function newPersonTemplate(cluster: string): Promise<PersonDetails> {
  const query = `
    query NewPersonTemplate($cluster: String!) {
      newPersonTemplate(cluster: $cluster) {${PERSON_DETAILS_SELECTION}
      }
    }
  `;
  return (await request<{ newPersonTemplate: PersonDetails }>(query, { cluster })).newPersonTemplate;
}

// Where a tutor may add someone (confirmed with cluster-notebook 2026-12-24, their #628 and #635): every nucleus and
// locality in the clusters the caller tutors in, with the cluster each is in. locationId is what createPerson takes as
// moveTo; null for a nucleus at its cluster, which can't be sent (the form leaves those out). No arguments: it reads the
// caller's own places.
export async function circleCreatePlaces(): Promise<StudyPlace[]> {
  const query = `
    query CircleCreatePlaces {
      circleCreatePlaces { id name kind locationId clusterName }
    }
  `;
  return (await request<{ circleCreatePlaces: StudyPlace[] }>(query, {})).circleCreatePlaces;
}

// createPerson: makes the person with every field of the patch, all or nothing; moveTo (a Location.id in the cluster)
// places them, else they're placed at the cluster. Kept here only: nothing goes to SRP.
// FIRST_NAME_REQUIRED, FORBIDDEN, NOT_FOUND, OTHER_CLUSTER, LOCATION_NOT_FOUND, NOT_A_PLACE and the patch's own codes.
// "How do you know them?" is asked after Save (HowKnown, the owner's choice, Q197), so createPerson's note isn't sent.
export async function createPerson(cluster: string, patch: PersonDetailsPatch, moveTo: string | null): Promise<PersonDetails> {
  const decl = ['$cluster: String!', '$patch: PersonDetailsPatch!', ...(moveTo ? ['$moveTo: String'] : [])];
  const args = ['cluster: $cluster', 'patch: $patch', ...(moveTo ? ['moveTo: $moveTo'] : [])];
  const mutation = `
    mutation CreatePerson(${decl.join(', ')}) {
      createPerson(${args.join(', ')}) {${PERSON_DETAILS_SELECTION}
      }
    }
  `;
  return (await request<{ createPerson: PersonDetails }>(mutation, { cluster, patch, ...(moveTo ? { moveTo } : {}) })).createPerson;
}

// Notes on people (Q194; confirmed with cluster-notebook 2026-12-12). Newest first; before: the id of the oldest shown.
// Only the notes the caller may see. byApp: written by the app (kind says which change); author: who wrote it, or whose
// change it notes. Text is plain, trimmed, line breaks kept, at most 2000 characters.
export type PersonNoteKind = 'CREATED' | 'MOVED' | 'ROLE_GIVEN' | 'ROLE_ENDED' | 'HIDDEN' | 'UNHIDDEN' | 'ARCHIVED' | 'UNARCHIVED' | 'MERGED';
// hasUserText (confirmed with cluster-notebook 2026-12-13, their #449): true for a typed note and an "Added: <text>" one.
export interface PersonNote { id: string; createdAt: string; text: string; byApp: boolean; kind: PersonNoteKind | null; canDelete: boolean; author: PersonSummary | null; hasUserText: boolean }
const PERSON_NOTE_SELECTION = `id createdAt text byApp kind canDelete hasUserText author { ${PERSON_SUMMARY_SELECTION} }`;
export const NOTES_PAGE = 10;

export async function getPersonNotes(individualId: string, nucleusId: string | null, before: string | null): Promise<{ notes: PersonNote[]; more: boolean } | null> {
  const query = `
    query PersonNotes($individualId: String!, $nucleusId: String, $limit: Int, $before: String) {
      personNotes(individualId: $individualId, nucleusId: $nucleusId, limit: $limit, before: $before) { notes { ${PERSON_NOTE_SELECTION} } more }
    }
  `;
  return (await request<{ personNotes: { notes: PersonNote[]; more: boolean } | null }>(query, { individualId, nucleusId, limit: NOTES_PAGE, before })).personNotes;
}

// NOTE_EMPTY, NOTE_TOO_LONG (over 2000), FORBIDDEN unless canAddNote, NOT_FOUND.
// fillAddedNote (confirmed with cluster-notebook 2026-12-13): when the person's CREATED note is still a plain "Added."
// the caller wrote, it becomes "Added: <text>" (same id); otherwise an ordinary note is added, so nothing is lost.
export async function addPersonNote(individualId: string, text: string, fillAddedNote = false): Promise<PersonNote> {
  const mutation = fillAddedNote ? `
    mutation AddPersonNote($individualId: String!, $text: String!, $fillAddedNote: Boolean) {
      addPersonNote(individualId: $individualId, text: $text, fillAddedNote: $fillAddedNote) { ${PERSON_NOTE_SELECTION} }
    }
  ` : `
    mutation AddPersonNote($individualId: String!, $text: String!) {
      addPersonNote(individualId: $individualId, text: $text) { ${PERSON_NOTE_SELECTION} }
    }
  `;
  return (await request<{ addPersonNote: PersonNote }>(mutation, { individualId, text, ...(fillAddedNote ? { fillAddedNote } : {}) })).addPersonNote;
}

// For good. FORBIDDEN unless the note's canDelete; NOT_FOUND.
export async function deletePersonNote(noteId: string): Promise<boolean> {
  const mutation = `
    mutation DeletePersonNote($noteId: String!) {
      deletePersonNote(noteId: $noteId)
    }
  `;
  return (await request<{ deletePersonNote: boolean }>(mutation, { noteId })).deletePersonNote;
}
