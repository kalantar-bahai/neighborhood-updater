// Activities (children's classes, junior youth groups, study circles) and their rosters, read only, plus an admin's
// link of an activity to a nucleus (#257, step 1).
// Confirmed with cluster-notebook 2026-12-03 (their #219): the shape below. `title` is composed by cluster-notebook
// ("<current grade/text/book>, <locality>"); a roster's total = people + others + outsideRegion, where `others` are
// hidden, not readable or not in our records. The list comes running first, then newest start.

import type { ActivityDeleteImpact, DatePrecision } from '@kalantar-bahai/activity-ui';
import { request } from './request';

export type ActivityTypeCode = 'cc' | 'jyg' | 'sc';

// individualId is null for someone SRP lists whom we hold no record of, shown by SRP's names (owner, Q62). `current`
// is false once they stopped coming (cn#225): an item's roster keeps everyone who took part in it; Activity.facilitators
// and participants list only current people (and count only them). Null (not said yet) is read as current.
export type RosterPerson = {
  individualId: string | null;
  firstName: string | null;
  familyName: string | null;
  coFacilitator: boolean | null;
  completed: boolean | null;
  current: boolean | null;
  // Confirmed with cluster-notebook 2026-12-08 (their #398, owner's Q172): set for an archived person, who stays on
  // rosters, listed by name to anyone who may see the roster. Only their person page is limited to an Administrator or CSO.
  archivedAt?: string | null;
  // Confirmed with cluster-notebook 2026-12-12 (their #424): as PersonSummary.inSrp; true for someone SRP lists whom we
  // hold no record of. For the SRP dot after the name (#371). False for someone kept on the activity here only
  // (cluster-notebook #616, owner's #567): SRP took the activity without them.
  inSrp?: boolean;
  // Confirmed with cluster-notebook 2026-12-24 (their #616 part 2): a here-only entry with the same name and role as
  // someone SRP lists on this activity whom we hold no record of. Both are shown, nothing is merged, and it is left out
  // of notInSrp so nobody counts twice. Shown with PossibleMatchTag (#568).
  possibleMatch?: boolean;
  // Confirmed with cluster-notebook 2026-12-24 (their #626): true when the caller may take this person off now (an
  // editor: everyone on an open activity; a tutor of an open circle: everyone on it); false on a completed activity
  // and on the study items' rosters. The "−" shows only when it is true (activity-ui's RosterPeople).
  canRemove?: boolean;
  // Confirmed with cluster-notebook 2026-12-30 (#767): this caller may change `current` on a finished activity
  // (ENDED_CURRENT). canRemove stays false there: a finished activity's "−" goes by changeKinds (endedRemovable).
  canMarkCurrent?: boolean;
  // Confirmed with cluster-notebook 2026-12-30 (#782/#783): this caller may delete them, added by mistake
  // (deletePersonFromActivity), on an open activity's roster or its current item's, when changeKinds has DELETE_PERSON.
  // Under a completed item (#801): they may use its bin (removeFromStudyItem), by the change it would ask for.
  canDelete?: boolean;
};

export type Roster = { people: RosterPerson[]; others: number; outsideRegion: number; total: number };

export type ActivityStudyItem = {
  name: string | null;
  shortName: string | null;
  title: string | null;
  // As on Activity (cluster-notebook #785, #655): null means to the day.
  startDatePrecision?: DatePrecision | null;
  endDatePrecision?: DatePrecision | null;
  startDate: string | null;
  endDate: string | null;
  completed: boolean;
  completedCount: number;
  facilitators: Roster;
  participants: Roster;
};

export type Activity = {
  id: string;
  activityType: ActivityTypeCode;
  title: string;
  startDate: string | null;
  endDate: string | null;
  completed: boolean;
  // Confirmed with cluster-notebook 2026-12-30 (their #785): how precisely SRP holds the dates, DAY, MONTH or YEAR;
  // null means to the day (#655).
  startDatePrecision?: DatePrecision | null;
  endDatePrecision?: DatePrecision | null;
  // Confirmed with cluster-notebook 2026-12-30: true when SRP's comment carries #suspended (what Suspend writes); the
  // top line then says "Suspended" (#651).
  suspended?: boolean;
  nucleusId: string | null;
  placeName: string;
  localityName: string | null;
  // Confirmed with cluster-notebook 2026-12-06 (their #312): when this activity's locality's rosters were last read from
  // SRP; null if never (#321).
  rostersReadAt: string | null;
  linkedHere: boolean;
  commentTags: string[];
  // SRP's comment as SRP holds it (srp-client's own tag removed), shown at the bottom of the page like a person's (#263).
  comments: string | null;
  srpParticipants: number | null;
  facilitators: Roster;
  participants: Roster;
  currentStudyItem: ActivityStudyItem | null;
  completedStudyItems: ActivityStudyItem[];
  // Changes not yet confirmed by SRP, and refused or failed ones until dismissed (#259).
  pendingChanges: ActivityChange[];
  // What this caller may ask for on this activity (cluster-notebook #234): the kinds SRP is sent, every kind for an
  // administrator of its cluster (for the watched first send), none without edit access. Never CREATE.
  changeKinds: ActivityChangeKind[];
  // Whether "+ Add" may name someone SRP doesn't have yet; cluster-notebook creates them in SRP first (#235). By the
  // same rule as changeKinds: once person creation is on, or always for an administrator of the cluster.
  canAddPeopleNotInSrp: boolean;
  // Confirmed with cluster-notebook 2026-12-29 (their #762/#763, for #637): whether this caller may delete it (an
  // Administrator, or a CSO whose area holds it; DELETE is in changeKinds by the same rule), and what goes with it
  // (null unless canDelete). tutorNotes is null while tutor notes are kept.
  canDelete: boolean;
  deleteImpact: ActivityDeleteImpact | null;
};

// Confirmed with cluster-notebook 2026-12-03 (their #225): every change goes to SRP, and our data changes only once SRP
// confirms it. A kind not yet turned on waits PENDING with code SRP_CANNOT_TAKE_YET. Refused at send time: REFUSED with
// SRP_REFUSED (message has SRP's reason), or FAILED.
export type ActivityChangeStatus = 'PENDING' | 'SENDING' | 'DONE' | 'REFUSED' | 'FAILED';
// MERGE_MOVE (cluster-notebook #331): a merge's move of one roster entry, queued by the merge worker only; never in
// changeKinds. A kind added later is shown by its summary like any other.
export type ActivityChangeKind = 'ADD_PERSON' | 'REMOVE_PERSON' | 'COMPLETE' | 'SUSPEND' | 'CREATE' | 'LINK' | 'CORRECT' | 'MERGE_MOVE' | 'DELETE'
  // #647 (cluster-notebook #767): a finished activity's roster and Current, an activity's dates, a completed item's.
  | 'ENDED_ADD' | 'ENDED_REMOVE' | 'ENDED_CURRENT' | 'ACTIVITY_DATES' | 'ITEM_DATES' | 'ITEM_FACILITATOR'
  // Q69 (cluster-notebook #783): the bin, someone added by mistake deleted from an open activity and all its items.
  | 'DELETE_PERSON';
// Confirmed with cluster-notebook 2026-12-03 (their #238/#239): what the change asks for, so the app can draw it while it
// waits for SRP, after a reload too. Someone the caller can't see has null id and name. In COMPLETE, people are those
// added before, those with a mark and those continuing (a continuing teacher has role null: match by id); anyone current
// not listed stops when there is a next item. CORRECT's completed null means taken off the item.
// Confirmed with cluster-notebook 2026-12-30 (#770): current is ENDED_CURRENT's new mark; leaves is true when they come
// off (ENDED_REMOVE, an ITEM_FACILITATOR remove); coFacilitator for a facilitator added.
export type ActivityChangePerson = {
  individualId: string | null; name: string | null; role: ActivityRole | null;
  completed: boolean | null; continues: boolean | null; addedBefore: boolean | null;
  current?: boolean | null; coFacilitator?: boolean | null; leaves?: boolean | null;
};
export type ActivityChange = {
  id: string;
  activityId: string | null;
  kind: ActivityChangeKind;
  summary: string;
  status: ActivityChangeStatus;
  code: string | null;
  message: string | null;
  requestedAt: string;
  people: ActivityChangePerson[];
  endDate: string | null;
  item: { name: string | null; startDate: string | null } | null;
  next: { name: string | null; startDate: string | null } | null;
  // CREATE: when it starts, its kind and nucleus; LINK: the nucleus. ACTIVITY_DATES: the new dates (null: unchanged);
  // ITEM_DATES: the item's new dates, with `item` as it stands.
  startDate: string | null;
  // ENDED_ADD and ENDED_REMOVE: the completed items they go on or come off, and their mark on each (#770).
  items?: { name: string | null; startDate: string | null; completed: boolean | null }[] | null;
  activityType: ActivityTypeCode | null;
  nucleusId: string | null;
};

export type ActivityRole = 'FACILITATOR' | 'PARTICIPANT';
// A grade, text or book, in SRP's order. Its `name` is what a change names it by.
export type StudyItem = { name: string; shortName: string | null; title: string | null; sequence: number | null };

const ROSTER = '{ people { individualId firstName familyName coFacilitator completed current archivedAt inSrp possibleMatch canRemove canMarkCurrent canDelete } others outsideRegion total }';
export const ACTIVITY_CHANGE = 'id activityId kind summary status code message requestedAt people { individualId name role completed continues addedBefore current coFacilitator leaves } endDate item { name startDate } next { name startDate } startDate activityType nucleusId items { name startDate completed }';
const CHANGE = ACTIVITY_CHANGE;
const ITEM = `name shortName title startDate endDate startDatePrecision endDatePrecision completed completedCount facilitators ${ROSTER} participants ${ROSTER}`;
const ACTIVITY = `
  id activityType title startDate endDate startDatePrecision endDatePrecision completed suspended nucleusId placeName localityName rostersReadAt linkedHere
  commentTags comments srpParticipants facilitators ${ROSTER} participants ${ROSTER}
  currentStudyItem { ${ITEM} } completedStudyItems { ${ITEM} }
  pendingChanges { ${CHANGE} } changeKinds canAddPeopleNotInSrp canDelete deleteImpact { gatherings gatheringNotes tutorNotes }
`;

// The group's neighbourhoods (the page's own first, as the card's "Including" totals) and their activities, running
// first. Each activity carries its nucleusId, so the list can group them.
// pendingCreates: new activities waiting for SRP (they have no Activity yet). createAllowed: whether this caller may
// start one at this nucleus (cluster-notebook #234, by the same rule as Activity.changeKinds).
export async function getActivityList(name: string, includeChildren: boolean): Promise<{
  nuclei: { id: string; name: string }[]; activities: Activity[]; pendingCreates: ActivityChange[]; createAllowed: boolean; peopleNotInSrpAllowed: boolean;
} | null> {
  const query = `
    query ActivityList($name: String!, $includeChildren: Boolean!) {
      nucleus(name: $name) { activityCreateAllowed activityPeopleNotInSrpAllowed group(includeChildren: $includeChildren) {
        nuclei { id name } activityList { ${ACTIVITY} } pendingActivityCreates { ${CHANGE} }
      } }
    }
  `;
  type Group = { nuclei: { id: string; name: string }[]; activityList: Activity[]; pendingActivityCreates?: ActivityChange[] };
  const data = await request<{ nucleus: { activityCreateAllowed?: boolean; activityPeopleNotInSrpAllowed?: boolean; group: Group } | null }>(query, { name, includeChildren });
  const group = data.nucleus?.group;
  return group
    ? {
      nuclei: group.nuclei, activities: group.activityList, pendingCreates: group.pendingActivityCreates ?? [],
      createAllowed: !!data.nucleus?.activityCreateAllowed, peopleNotInSrpAllowed: !!data.nucleus?.activityPeopleNotInSrpAllowed,
    }
    : null;
}

// Null when the activity isn't there or the caller may not see it.
export async function getActivity(id: string): Promise<Activity | null> {
  const query = `query Activity($id: String!) { activity(id: $id) { ${ACTIVITY} } }`;
  return (await request<{ activity: Activity | null }>(query, { id })).activity;
}

// Cluster admins only: activities SRP places on no nucleus, by locality, running first.
export async function getUnlinkedActivities(clusterId: string): Promise<Activity[]> {
  const query = `query UnlinkedActivities($clusterId: String!) { unlinkedActivities(clusterId: $clusterId) { ${ACTIVITY} } }`;
  return (await request<{ unlinkedActivities: Activity[] }>(query, { clusterId })).unlinkedActivities;
}

// A nucleus SRP has: queued, and sets the activity's neighbourhood in SRP (cn#225). Otherwise kept in cluster-notebook
// only. Refusals: ACTIVITY_LINKED_BY_SRP, NUCLEUS_OTHER_CLUSTER, NOT_LINKED_HERE, NOT_FOUND, FORBIDDEN.
export async function linkActivity(activityId: string, nucleusId: string): Promise<Activity> {
  const query = `mutation LinkActivity($activityId: String!, $nucleusId: String!) { linkActivity(activityId: $activityId, nucleusId: $nucleusId) { ${ACTIVITY} } }`;
  return (await request<{ linkActivity: Activity }>(query, { activityId, nucleusId })).linkActivity;
}

export async function unlinkActivity(activityId: string): Promise<Activity> {
  const query = `mutation UnlinkActivity($activityId: String!) { unlinkActivity(activityId: $activityId) { ${ACTIVITY} } }`;
  return (await request<{ unlinkActivity: Activity }>(query, { activityId })).unlinkActivity;
}

// Guided changes (#259). Each returns the queued ActivityChange. Refusals at request time: FORBIDDEN, NOT_FOUND,
// PERSON_NOT_IN_SRP, ACTIVITY_NOT_IN_SRP, NOT_WRITABLE, ACTIVITY_COMPLETED, NO_CURRENT_ITEM, NO_NEXT_FOR_STUDY_CIRCLE,
// UNKNOWN_STUDY_ITEM, BAD_DATE, NOT_ON_ITEM, NUCLEUS_OTHER_CLUSTER, END_WITH_TEACHER_NOT_CURRENT. Someone SRP lacks is kept here at once (DONE, KEPT_HERE; cluster-notebook #616).

export async function getStudyItems(activityType: ActivityTypeCode): Promise<StudyItem[]> {
  const query = 'query StudyItems($activityType: String!) { studyItems(activityType: $activityType) { name shortName title sequence } }';
  return (await request<{ studyItems: StudyItem[] }>(query, { activityType })).studyItems;
}

// Adding someone no longer current makes them current again.
export async function addActivityPerson(activityId: string, individualId: string, role: ActivityRole): Promise<ActivityChange> {
  const query = `mutation AddActivityPerson($activityId: String!, $individualId: String!, $role: ActivityRole!) {
    addActivityPerson(activityId: $activityId, individualId: $individualId, role: $role) { ${CHANGE} } }`;
  return (await request<{ addActivityPerson: ActivityChange }>(query, { activityId, individualId, role })).addActivityPerson;
}

// They stop being current; kept in the item's history.
export async function removeActivityPerson(activityId: string, individualId: string, role: ActivityRole): Promise<ActivityChange> {
  const query = `mutation RemoveActivityPerson($activityId: String!, $individualId: String!, $role: ActivityRole!) {
    removeActivityPerson(activityId: $activityId, individualId: $individualId, role: $role) { ${CHANGE} } }`;
  return (await request<{ removeActivityPerson: ActivityChange }>(query, { activityId, individualId, role })).removeActivityPerson;
}

// Q69 (confirmed with cluster-notebook 2026-12-30, their #782/#783): delete someone added by mistake from an open
// activity and every item they're on; SRP loses their participation. A PENDING add of them is cancelled instead.
export async function deletePersonFromActivity(activityId: string, individualId: string, role: ActivityRole): Promise<ActivityChange> {
  const query = `mutation DeletePersonFromActivity($activityId: String!, $individualId: String!, $role: ActivityRole!) {
    deletePersonFromActivity(activityId: $activityId, individualId: $individualId, role: $role) { ${CHANGE} } }`;
  return (await request<{ deletePersonFromActivity: ActivityChange }>(query, { activityId, individualId, role })).deletePersonFromActivity;
}

export type CompleteInput = {
  endDate: string;
  // Only people with a record here; anyone not marked keeps SRP's default (completed).
  marks: { individualId: string; completed: boolean }[];
  addedBefore: { individualId: string; role: ActivityRole }[];
  // null ends the activity (always null for a study circle).
  next: { studyItem: string; startDate: string; continuing: string[] } | null;
};

export async function completeStudyItem(activityId: string, input: CompleteInput): Promise<ActivityChange> {
  const query = `mutation CompleteStudyItem($activityId: String!, $endDate: Date!, $marks: [ActivityMarkInput!]!,
    $addedBefore: [ActivityPersonInput!]!, $next: NextStudyItemInput) {
    completeStudyItem(activityId: $activityId, endDate: $endDate, marks: $marks, addedBefore: $addedBefore, next: $next) { ${CHANGE} } }`;
  return (await request<{ completeStudyItem: ActivityChange }>(query, { activityId, ...input })).completeStudyItem;
}

export async function suspendActivity(activityId: string, endDate: string): Promise<ActivityChange> {
  const query = `mutation SuspendActivity($activityId: String!, $endDate: Date!) { suspendActivity(activityId: $activityId, endDate: $endDate) { ${CHANGE} } }`;
  return (await request<{ suspendActivity: ActivityChange }>(query, { activityId, endDate })).suspendActivity;
}

export type CreateInput = { activityType: ActivityTypeCode; nucleusId?: string; placeId?: string; startDate: string; studyItem: string; facilitators: string[]; participants: string[] };

export async function createActivity(input: CreateInput): Promise<ActivityChange> {
  // At a nucleus, or at a locality in no nucleus (#538; cluster-notebook #564, confirmed 2026-12-20): exactly one of the two.
  const query = `mutation CreateActivity($activityType: String!, $nucleusId: String, $placeId: String, $startDate: Date!, $studyItem: String!,
    $facilitators: [String!]!, $participants: [String!]!) {
    createActivity(activityType: $activityType, nucleusId: $nucleusId, placeId: $placeId, startDate: $startDate, studyItem: $studyItem,
      facilitators: $facilitators, participants: $participants) { ${CHANGE} } }`;
  return (await request<{ createActivity: ActivityChange }>(query, { ...input, nucleusId: input.nucleusId ?? null, placeId: input.placeId ?? null })).createActivity;
}

// A completed item's mark for one participant. Confirmed with cluster-notebook 2026-12-03: true or false changes their
// mark, or adds someone not on the item yet. Taking someone off an item is a separate mutation the app doesn't offer.
export type CorrectInput = { activityId: string; studyItem: string; itemStartDate: string; individualId: string; completed: boolean };

export async function correctCompletedItem(input: CorrectInput): Promise<ActivityChange> {
  const query = `mutation CorrectCompletedItem($activityId: String!, $studyItem: String!, $itemStartDate: Date!, $individualId: String!, $completed: Boolean!) {
    correctCompletedItem(activityId: $activityId, studyItem: $studyItem, itemStartDate: $itemStartDate, individualId: $individualId, completed: $completed) { ${CHANGE} } }`;
  return (await request<{ correctCompletedItem: ActivityChange }>(query, input)).correctCompletedItem;
}

// #647 (cluster-notebook #767): changes to a finished activity, an activity's dates, and a completed item. Each waits
// for SRP like the others. itemStart: the item's start date, telling a repeated grade apart (null when its name is
// unique among the completed items).
export type EndedAddInput = {
  activityId: string; individualId: string; role: ActivityRole; coFacilitator: boolean;
  items: { studyItem: string; itemStart: string | null; completed: boolean }[] | null; completed: boolean | null;
};
export async function addToEndedActivity(input: EndedAddInput): Promise<ActivityChange> {
  const query = `mutation AddToEndedActivity($activityId: String!, $individualId: String!, $role: ActivityRole!, $coFacilitator: Boolean!, $items: [EndedItemInput!], $completed: Boolean) {
    addToEndedActivity(activityId: $activityId, individualId: $individualId, role: $role, coFacilitator: $coFacilitator, items: $items, completed: $completed) { ${CHANGE} } }`;
  return (await request<{ addToEndedActivity: ActivityChange }>(query, input)).addToEndedActivity;
}

export async function removeFromEndedActivity(activityId: string, individualId: string, role: ActivityRole): Promise<ActivityChange> {
  const query = `mutation RemoveFromEndedActivity($activityId: String!, $individualId: String!, $role: ActivityRole!) {
    removeFromEndedActivity(activityId: $activityId, individualId: $individualId, role: $role) { ${CHANGE} } }`;
  return (await request<{ removeFromEndedActivity: ActivityChange }>(query, { activityId, individualId, role })).removeFromEndedActivity;
}

export async function setEndedActivityCurrent(activityId: string, individualId: string, role: ActivityRole, current: boolean): Promise<ActivityChange> {
  const query = `mutation SetEndedActivityCurrent($activityId: String!, $individualId: String!, $role: ActivityRole!, $current: Boolean!) {
    setEndedActivityCurrent(activityId: $activityId, individualId: $individualId, role: $role, current: $current) { ${CHANGE} } }`;
  return (await request<{ setEndedActivityCurrent: ActivityChange }>(query, { activityId, individualId, role, current })).setEndedActivityCurrent;
}

// null leaves a date as it is; the end only on a finished activity.
export async function setActivityDates(activityId: string, startDate: string | null, endDate: string | null): Promise<ActivityChange> {
  const query = `mutation SetActivityDates($activityId: String!, $startDate: Date, $endDate: Date) {
    setActivityDates(activityId: $activityId, startDate: $startDate, endDate: $endDate) { ${CHANGE} } }`;
  return (await request<{ setActivityDates: ActivityChange }>(query, { activityId, startDate, endDate })).setActivityDates;
}

export type ItemRef = { activityId: string; studyItem: string; itemStart: string | null };
export async function setStudyItemDates(input: ItemRef & { startDate: string; endDate: string }): Promise<ActivityChange> {
  const query = `mutation SetStudyItemDates($activityId: String!, $studyItem: String!, $startDate: Date!, $endDate: Date!, $itemStart: Date) {
    setStudyItemDates(activityId: $activityId, studyItem: $studyItem, startDate: $startDate, endDate: $endDate, itemStart: $itemStart) { ${CHANGE} } }`;
  return (await request<{ setStudyItemDates: ActivityChange }>(query, input)).setStudyItemDates;
}

// The bin under a completed item (confirmed with cluster-notebook 2026-12-30, their #801; owner Q69-3): off that item
// only (CORRECT with no mark, ITEM_FACILITATOR with none), and off the activity too when it was their last item there
// (DELETE_PERSON while open, ENDED_REMOVE once ended). Offered where that row's canDelete.
export async function removeFromStudyItem(input: ItemRef & { individualId: string; role: ActivityRole }): Promise<ActivityChange> {
  const query = `mutation RemoveFromStudyItem($activityId: String!, $studyItem: String!, $individualId: String!, $role: ActivityRole!, $itemStart: Date) {
    removeFromStudyItem(activityId: $activityId, studyItem: $studyItem, individualId: $individualId, role: $role, itemStart: $itemStart) { ${CHANGE} } }`;
  return (await request<{ removeFromStudyItem: ActivityChange }>(query, input)).removeFromStudyItem;
}

export async function setItemFacilitator(input: ItemRef & { individualId: string; coFacilitator: boolean }): Promise<ActivityChange> {
  const query = `mutation SetItemFacilitator($activityId: String!, $studyItem: String!, $individualId: String!, $coFacilitator: Boolean!, $itemStart: Date) {
    setItemFacilitator(activityId: $activityId, studyItem: $studyItem, individualId: $individualId, coFacilitator: $coFacilitator, itemStart: $itemStart) { ${CHANGE} } }`;
  return (await request<{ setItemFacilitator: ActivityChange }>(query, input)).setItemFacilitator;
}

export async function removeItemFacilitator(input: ItemRef & { individualId: string }): Promise<ActivityChange> {
  const query = `mutation RemoveItemFacilitator($activityId: String!, $studyItem: String!, $individualId: String!, $itemStart: Date) {
    removeItemFacilitator(activityId: $activityId, studyItem: $studyItem, individualId: $individualId, itemStart: $itemStart) { ${CHANGE} } }`;
  return (await request<{ removeItemFacilitator: ActivityChange }>(query, input)).removeItemFacilitator;
}

// Undo before sending: only while PENDING. After that, Undo is the opposite change.
export async function cancelActivityChange(id: string): Promise<ActivityChange> {
  const query = `mutation CancelActivityChange($changeId: String!) { cancelActivityChange(changeId: $changeId) { ${CHANGE} } }`;
  return (await request<{ cancelActivityChange: ActivityChange }>(query, { changeId: id })).cancelActivityChange;
}

// Deletes an activity (#637; cluster-notebook #763). One SRP doesn't have is deleted at once (DONE, DELETED_HERE, its
// activityId null); otherwise the delete waits as a change, and SRP's copy goes first. Its gatherings, rosters and
// study items go with it; each person on it has their books read again.
export async function deleteActivity(activityId: string): Promise<ActivityChange> {
  const query = `mutation DeleteActivity($activityId: String!) { deleteActivity(activityId: $activityId) { ${CHANGE} } }`;
  return (await request<{ deleteActivity: ActivityChange }>(query, { activityId })).deleteActivity;
}

// Clears a REFUSED or FAILED change.
export async function dismissActivityChange(id: string): Promise<ActivityChange> {
  const query = `mutation DismissActivityChange($changeId: String!) { dismissActivityChange(changeId: $changeId) { ${CHANGE} } }`;
  return (await request<{ dismissActivityChange: ActivityChange }>(query, { changeId: id })).dismissActivityChange;
}

// Where a new activity may be started, from the places a link names (#570): nuclei by name (the app knows their ids)
// and localities or clusters by id. Each is asked with the flag its own page uses (Nucleus.activityCreateAllowed,
// Place.canEditActivities), all in one request. A cluster is left out, since a create there names a locality, and so is
// an Area, whose page asks where in it. Unknown or unreadable ones come back null and are left out too.
export type CreatePlace = {
  owner: { nucleus: string } | { place: string; name: string; cluster: string };
  name: string;
  peopleNotInSrpAllowed: boolean;
};

export async function getCreatePlaces(nucleusNames: string[], placeIds: string[]): Promise<CreatePlace[]> {
  if (nucleusNames.length === 0 && placeIds.length === 0) return [];
  const vars: Record<string, string> = {};
  nucleusNames.forEach((n, i) => { vars[`n${i}`] = n; });
  placeIds.forEach((p, i) => { vars[`p${i}`] = p; });
  const fields = [
    ...nucleusNames.map((_, i) => `n${i}: nucleus(name: $n${i}) { name nucleusType activityCreateAllowed activityPeopleNotInSrpAllowed }`),
    ...placeIds.map((_, i) => `p${i}: place(id: $p${i}) { id name type cluster { name } canEditActivities activityPeopleNotInSrpAllowed }`),
  ];
  const query = `query CreatePlaces(${Object.keys(vars).map(k => `$${k}: String!`).join(', ')}) { ${fields.join(' ')} }`;
  type N = { name: string; nucleusType: string | null; activityCreateAllowed?: boolean; activityPeopleNotInSrpAllowed?: boolean } | null;
  type P = { id: string; name: string; type: string; cluster: { name: string }; canEditActivities?: boolean; activityPeopleNotInSrpAllowed?: boolean } | null;
  const data = await request<Record<string, N | P>>(query, vars);
  const out: CreatePlace[] = [];
  nucleusNames.forEach((_, i) => {
    const n = data[`n${i}`] as N;
    if (n?.activityCreateAllowed && n.nucleusType !== 'Area') out.push({ owner: { nucleus: n.name }, name: n.name, peopleNotInSrpAllowed: !!n.activityPeopleNotInSrpAllowed });
  });
  placeIds.forEach((_, i) => {
    const p = data[`p${i}`] as P;
    if (p?.canEditActivities === true && p.type === 'LOCALITY') out.push({ owner: { place: p.id, name: p.name, cluster: p.cluster.name }, name: p.name, peopleNotInSrpAllowed: !!p.activityPeopleNotInSrpAllowed });
  });
  return out;
}
