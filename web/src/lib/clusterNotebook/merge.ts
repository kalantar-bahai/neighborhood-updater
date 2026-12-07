import { request } from './request';
import type { Activity, ActivityRole } from './activities';

// Merging two people (Q134, /admin/merge). Confirmed with cluster-notebook 2026-12-06 (their #323): Administrator only
// (FORBIDDEN otherwise), both people in one cluster. The preview only reads cluster-notebook's database, never SRP.

// The activity as the preview names it (the same Activity object as elsewhere, only these fields selected).
export type MergeActivity = Pick<Activity, 'id' | 'activityType' | 'title' | 'placeName' | 'localityName'>;

// Only the basic details that differ. `field` is PersonDetailsPatch's name. Values are in personDetails' shapes:
// address a string, phones and emails lists, birthdate {date, estimated}, sex and devotionalHost enum names.
export type MergeSource = 'KEEP' | 'REMOVE';
export interface MergeField { field: string; keepValue: unknown; removeValue: unknown; suggested: MergeSource; sentToSrp: boolean }

// One row per roster entry of the person being removed, newest first. studyItemTitle is null for the activity's own roster.
export type MergeActivityOutcome = 'MOVE' | 'KEEPER_ALREADY_THERE' | 'BY_HAND';
export interface MergeActivityEntry {
  activity: MergeActivity; studyItemTitle: string | null; completed: boolean; role: ActivityRole | null; coFacilitator: boolean;
  outcome: MergeActivityOutcome;
}

// The keeper always keeps its own household.
export type MergeHouseholdOutcome = 'NONE' | 'REMOVE_LEAVES' | 'REMOVE_HOUSEHOLD_ENDS' | 'SAME_HOUSEHOLD';
export interface MergeHousehold { outcome: MergeHouseholdOutcome; householdId: string | null; message: string | null }

// Counts of what moves to the keeper. itemsBothHave: the keeper's value stays unless the patch sets it. Hides and
// cautions count only current ones.
export interface MergeLocalData {
  roles: number; hides: number; cautions: number; contacts: number; linkedContacts: number; items: number; itemsBothHave: number;
  spaceRecords: number; login: boolean;
}

// Things to do by hand in SRP. Empty when the removed person isn't in SRP. BOOKS_AND_COURSES and REGISTRATION have no
// activity and are always "check in SRP" (cluster-notebook can't see them); REGISTRATION only when the removed person is registered.
export type MergeByHandKind = 'COMPLETED_FACILITATOR' | 'CO_TUTOR' | 'BOOKS_AND_COURSES' | 'REGISTRATION';
export interface MergeByHandItem { kind: MergeByHandKind; activity: MergeActivity | null; studyItemTitle: string | null; message: string }

// Codes: SAME_PERSON (comes alone, every other list empty), NOT_SAME_CLUSTER, BOTH_HAVE_LOGIN, KEEP_NOT_IN_SRP (only the
// removed person is in SRP: swap them), MERGE_OPEN, CHANGES_WAITING, REMOVE_IS_HOUSEHOLD_CONTACT, INVITATION_PENDING.
export interface MergeBlocker { code: string; message: string }

export interface MergePreview {
  keepId: string; removeId: string; fields: MergeField[]; activities: MergeActivityEntry[]; household: MergeHousehold;
  localData: MergeLocalData; byHand: MergeByHandItem[]; blockers: MergeBlocker[];
  // Handed back to startMerge, which refuses with STALE if anything shown here has changed.
  token: string;
}

const ACTIVITY = 'activity { id activityType title placeName localityName }';
const PREVIEW = `keepId removeId
  fields { field keepValue removeValue suggested sentToSrp }
  activities { ${ACTIVITY} studyItemTitle completed role coFacilitator outcome }
  household { outcome householdId message }
  localData { roles hides cautions contacts linkedContacts items itemsBothHave spaceRecords login }
  byHand { kind ${ACTIVITY} studyItemTitle message }
  blockers { code message }
  token`;

export async function canMergePeople(): Promise<boolean> {
  return (await request<{ canMergePeople: boolean }>('query CanMergePeople { canMergePeople }', {})).canMergePeople;
}

// Errors: FORBIDDEN, NOT_FOUND. Reasons not to merge come back as blockers, not errors.
export async function getMergePreview(keepId: string, removeId: string): Promise<MergePreview> {
  const query = `query MergePreview($keepId: String!, $removeId: String!) { mergePreview(keepId: $keepId, removeId: $removeId) { ${PREVIEW} } }`;
  return (await request<{ mergePreview: MergePreview }>(query, { keepId, removeId })).mergePreview;
}
