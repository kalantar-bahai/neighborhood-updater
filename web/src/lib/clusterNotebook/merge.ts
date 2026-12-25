import { request } from './request';
import type { Activity, ActivityRole } from './activities';
import type { PersonSrpActivities } from './people';
import type { PersonDetailsPatch } from '@kalantar-bahai/activity-ui';

// Merging two people (Q134, /admin/merge). Confirmed with cluster-notebook 2026-12-06 (their #323): Administrator only
// (FORBIDDEN otherwise), both people in one cluster. The preview only reads cluster-notebook's database, never SRP.

// The activity as the preview names it (the same Activity object as elsewhere, only these fields selected).
export type MergeActivity = Pick<Activity, 'id' | 'activityType' | 'title' | 'placeName' | 'localityName'>;

// Every basic detail (differs says which differ). `field` is PersonDetailsPatch's name. Values are in personDetails' shapes:
// address a string, phones and emails lists, birthdate {date, estimated}, sex and devotionalHost enum names.
export type MergeSource = 'KEEP' | 'REMOVE';
export interface MergeField {
  field: string; keepValue: unknown; removeValue: unknown; suggested: MergeSource; sentToSrp: boolean;
  // Confirmed with cluster-notebook 2026-12-06 (their #329; owner: edit the final fields, even ones the same but wrong):
  // all eight details are listed, in PersonDetailsPatch order; differs compares the values as given (phones and emails
  // as exact lists). A matching one has equal values and suggested KEEP. Optional only so a missing one counts as differing.
  differs?: boolean;
}

// One row per roster entry of the person being removed, newest first. studyItemTitle is null for the activity's own roster.
export type MergeActivityOutcome = 'MOVE' | 'KEEPER_ALREADY_THERE' | 'BY_HAND';
export interface MergeActivityEntry {
  activity: MergeActivity; studyItemTitle: string | null; completed: boolean; role: ActivityRole | null; coFacilitator: boolean;
  outcome: MergeActivityOutcome;
}

// The keeper always keeps its own household.
export type MergeHouseholdOutcome = 'NONE' | 'REMOVE_LEAVES' | 'REMOVE_HOUSEHOLD_ENDS' | 'SAME_HOUSEHOLD';
export interface MergeHousehold { outcome: MergeHouseholdOutcome; householdId: string | null; message: string | null }

// Counts of what moves to the keeper. itemsBothHave: the keeper's value stays unless the patch sets it. Cautions count
// only current ones. Hides aren't moved: cluster-notebook #361 drops the removed person's hides (owner 2026-12-07), so
// the deprecated `hides` (always 0) isn't queried.
export interface MergeLocalData {
  roles: number; cautions: number; contacts: number; linkedContacts: number; items: number; itemsBothHave: number;
  spaceRecords: number; login: boolean;
}

// Things to do by hand in SRP. Empty when the removed person isn't in SRP. BOOKS_AND_COURSES and REGISTRATION have no
// activity and are always "check in SRP" (cluster-notebook can't see them); REGISTRATION only when the removed person is registered.
// BOOK_RECORD (cluster-notebook #362): one per Books and Courses record the merge couldn't copy, with studyItemTitle
// set and the role and reason in message; while the copy step is off, the single BOOKS_AND_COURSES item comes instead.
// COMPLETED_ACTIVITY (cluster-notebook #367): a roster entry on an ended activity while moving those in SRP is off.
// BAHAI_ID (#383): like REGISTRATION, no activity; listed only while the merge records gate (#381) is off.
// Every kind is shown from its message (byHandLines), so a new one needs no change here beyond this list.
// SRP_STILL_LINKS (on a started merge only): SRP's own check before the delete found the person still linked; its message
// gives SRP's counts.
export type MergeByHandKind = 'COMPLETED_FACILITATOR' | 'CO_TUTOR' | 'BOOKS_AND_COURSES' | 'BOOK_RECORD' | 'COMPLETED_ACTIVITY' | 'REGISTRATION' | 'BAHAI_ID' | 'SRP_STILL_LINKS';
export interface MergeByHandItem { kind: MergeByHandKind; activity: MergeActivity | null; studyItemTitle: string | null; message: string }

// Codes: SRP_ACTIVITIES_NOT_CHECKED, ACTIVITIES_OUT_OF_REACH (Q150 C), SAME_PERSON (comes alone, every other list empty), NOT_SAME_CLUSTER, BOTH_HAVE_LOGIN, KEEP_NOT_IN_SRP (only the
// removed person is in SRP: swap them), MERGE_OPEN, CHANGES_WAITING, REMOVE_IS_HOUSEHOLD_CONTACT, INVITATION_PENDING.
export interface MergeBlocker { code: string; message: string }

// Confirmed with cluster-notebook 2026-12-07 (their #339, owner's Q150 C): the removed person's activities, as SRP lists
// them, in localities we don't read, which the merge can't move. type is cc, jyg or sc; role as SRP gives it.
export interface MergeOutOfReachItem { title: string | null; role: string | null; completed: boolean; startDate: string | null; completedDate: string | null }
export interface MergeOutOfReachActivity { type: string; locality: string | null; items: MergeOutOfReachItem[] }

// Confirmed with cluster-notebook 2026-12-07 (their #363, Q161): the removed person's own Books and Courses records
// (none an activity keeps: those follow the roster moves), from their latest check; [] when they aren't in SRP. Part of
// the token. copied: the merge copies it to the person kept, then removes it from the person removed; otherwise
// byHandReason says why in words (while the copy step is off, "the merge does not copy Books and Courses records yet").
export interface MergeBook {
  activityType: string; studyItem: string; title: string | null; role: string; completedDate: string | null;
  copied: boolean; byHandReason: string | null;
}

// Confirmed with cluster-notebook 2026-12-07 (their #379, owner's Q158: only a merge sets these): the preview's
// records list registration, then bahaiId, shaped like fields. registration's values are {registered, date} or null
// (not registered); bahaiId's are text. startMerge's keeperRecords sets them on the person kept, at the end (step
// KEEPER_RECORDS), after the person removed is deleted in SRP: a field left out keeps the keeper's value, null clears it.
// Refusals: REGISTRATION_DATE_REQUIRED, REGISTRATION_DATE_WITHOUT_REGISTRATION. If they can't be sent, the merge stops
// with code KEEPER_RECORDS_NOT_SENT and a message saying to set them in SRP by hand.
export interface MergeRegistration { registered: boolean; date: string | null }
export interface MergeKeeperRecords { registration?: MergeRegistration | null; bahaiId?: string | null }

export interface MergePreview {
  keepId: string; removeId: string; fields: MergeField[]; activities: MergeActivityEntry[]; household: MergeHousehold;
  localData: MergeLocalData; byHand: MergeByHandItem[]; blockers: MergeBlocker[];
  // Confirmed with cluster-notebook 2026-12-11 (their #412): the person removed is archived in SRP, so the merge unarchives
  // them there first (step UNARCHIVE). Only while archiving in SRP is on; the same rule lifts the PERSON_ARCHIVED blocker.
  unarchivesFirst?: boolean;
  // The removed person's check of their activities in SRP (checkSrpActivities); null when they aren't in SRP, and before
// the first check. Until it
  // has a result the SRP_ACTIVITIES_NOT_CHECKED blocker is there; ACTIVITIES_OUT_OF_REACH while outOfReach isn't empty.
  srpActivities: Pick<PersonSrpActivities, 'status' | 'requestedAt' | 'startedAt' | 'checkedAt' | 'error'> | null;
  outOfReach: MergeOutOfReachActivity[];
  books: MergeBook[];
  records: MergeField[];
  // Handed back to startMerge, which refuses with STALE if anything shown here has changed.
  token: string;
}

const ACTIVITY = 'activity { id activityType title placeName localityName }';
const PREVIEW = `keepId removeId
  fields { field keepValue removeValue suggested sentToSrp differs }
  activities { ${ACTIVITY} studyItemTitle completed role coFacilitator outcome }
  household { outcome householdId message }
  localData { roles cautions contacts linkedContacts items itemsBothHave spaceRecords login }
  byHand { kind ${ACTIVITY} studyItemTitle message }
  blockers { code message }
  unarchivesFirst
  srpActivities { status requestedAt startedAt checkedAt error }
  books { activityType studyItem title role completedDate copied byHandReason }
  records { field keepValue removeValue suggested sentToSrp differs }
  outOfReach { type locality items { title role completed startDate completedDate } }
  token`;

export async function canMergePeople(): Promise<boolean> {
  return (await request<{ canMergePeople: boolean }>('query CanMergePeople { canMergePeople }', {})).canMergePeople;
}

// Errors: FORBIDDEN, NOT_FOUND. Reasons not to merge come back as blockers, not errors.
export async function getMergePreview(keepId: string, removeId: string): Promise<MergePreview> {
  const query = `query MergePreview($keepId: String!, $removeId: String!) { mergePreview(keepId: $keepId, removeId: $removeId) { ${PREVIEW} } }`;
  return (await request<{ mergePreview: MergePreview }>(query, { keepId, removeId })).mergePreview;
}

// A started merge. keepName and removeName are as the preview showed them (before the patch); removeId is a plain id,
// since the person removed is gone at the end. steps are empty until the worker plans the merge.
export type PersonMergeStatus = 'PENDING' | 'RUNNING' | 'WAITING' | 'DONE' | 'PARTLY_DONE' | 'FAILED' | 'ABANDONED';
// In order: KEEPER_DETAILS, ROSTER_MOVE (one per roster entry), HOUSEHOLD, BY_HAND, SRP_DELETE, LOCAL_MOVE.
export interface MergeStep { kind: string; done: boolean; error: string | null }
export interface PersonMerge {
  id: string; keepId: string; removeId: string; keepName: string; removeName: string; status: PersonMergeStatus;
  code: string | null; message: string | null; steps: MergeStep[]; srpChanged: boolean; requestedAt: string; finishedAt: string | null;
  // Confirmed with cluster-notebook 2026-12-06 (their #333): what is still to do by hand in SRP while the merge waits
  // (WAITING, code WAITING_FOR_SRP_BY_HAND), and when SRP last checked (null before any check).
  byHandItems: MergeByHandItem[]; byHandCheckedAt: string | null;
}
const MERGE = `id keepId removeId keepName removeName status code message steps { kind done error } srpChanged requestedAt finishedAt
  byHandItems { kind ${ACTIVITY} studyItemTitle message } byHandCheckedAt`;

// All or nothing: refuses with STALE (anything the preview showed has changed), a blocker's code, or
// updatePersonDetails' codes for the patch, and then nothing is applied. `keeper` is applied to the person kept as an
// ordinary edit; null changes nothing. Only queues work for the worker.
// keeperRecords is left out of the request when none are chosen, so the keeper's registration and Bahá'í ID stay.
export async function startMerge(keepId: string, removeId: string, token: string, keeper: PersonDetailsPatch | null,
  keeperRecords: MergeKeeperRecords | null = null): Promise<PersonMerge> {
  const records = keeperRecords != null;
  const query = `mutation StartMerge($keepId: String!, $removeId: String!, $token: String!, $keeper: PersonDetailsPatch${records ? ', $keeperRecords: MergeKeeperRecords' : ''}) {
    startMerge(keepId: $keepId, removeId: $removeId, token: $token, keeper: $keeper${records ? ', keeperRecords: $keeperRecords' : ''}) { ${MERGE} }
  }`;
  const vars = { keepId, removeId, token, keeper, ...(records ? { keeperRecords } : {}) };
  return (await request<{ startMerge: PersonMerge }>(query, vars)).startMerge;
}

// Null for someone who isn't an Administrator, or an unknown id. Reads cluster-notebook's database only.
export async function getPersonMerge(id: string): Promise<PersonMerge | null> {
  const query = `query PersonMerge($id: String!) { personMerge(id: $id) { ${MERGE} } }`;
  return (await request<{ personMerge: PersonMerge | null }>(query, { id })).personMerge;
}

// Newest first; open: only PENDING, RUNNING and WAITING. Empty for someone who isn't an Administrator.
export async function getPersonMerges(open: boolean): Promise<PersonMerge[]> {
  const query = `query PersonMerges($open: Boolean) { personMerges(open: $open) { ${MERGE} } }`;
  return (await request<{ personMerges: PersonMerge[] }>(query, { open })).personMerges;
}

// Allowed in any status but RUNNING, DONE and ABANDONED (NOT_ABANDONABLE). Once SRP has changed (srpChanged), SRP is
// left part-way; nothing more is done in SRP or here.
export async function abandonMerge(id: string): Promise<PersonMerge> {
  const query = `mutation AbandonMerge($id: String!) { abandonMerge(id: $id) { ${MERGE} } }`;
  return (await request<{ abandonMerge: PersonMerge }>(query, { id })).abandonMerge;
}

// Confirmed with cluster-notebook 2026-12-06 (their #327): FAILED or PARTLY_DONE only (NOT_RETRYABLE); carries on from
// the step that failed. Only queues work for the worker.
export async function retryMerge(id: string): Promise<PersonMerge> {
  const query = `mutation RetryMerge($id: String!) { retryMerge(id: $id) { ${MERGE} } }`;
  return (await request<{ retryMerge: PersonMerge }>(query, { id })).retryMerge;
}

// The "Done — check again" button: asks the worker to try the SRP delete, srp-client re-reading the record first. If SRP
// still links the person, the merge comes back to WAITING_FOR_SRP_BY_HAND with an SRP_STILL_LINKS item. Refused with
// NOT_WAITING_BY_HAND unless the merge is waiting by hand. Only queues work for the worker.
export async function recheckMerge(id: string): Promise<PersonMerge> {
  const query = `mutation RecheckMerge($id: String!) { recheckMerge(id: $id) { ${MERGE} } }`;
  return (await request<{ recheckMerge: PersonMerge }>(query, { id })).recheckMerge;
}
