// Activities (children's classes, junior youth groups, study circles) and their rosters, read only, plus an admin's
// link of an activity to a nucleus (#257, step 1).
// Confirmed with cluster-notebook 2026-12-03 (their #219): the shape below. `title` is composed by cluster-notebook
// ("<current grade/text/book>, <locality>"); a roster's total = people + others + outsideRegion, where `others` are
// hidden, not readable or not in our records. The list comes running first, then newest start.

import { request } from './request';

export type ActivityTypeCode = 'cc' | 'jyg' | 'sc';

// individualId is null for someone SRP lists whom we hold no record of, shown by SRP's names (owner, Q62).
export type RosterPerson = {
  individualId: string | null;
  firstName: string | null;
  familyName: string | null;
  coFacilitator: boolean | null;
  completed: boolean | null;
};

export type Roster = { people: RosterPerson[]; others: number; outsideRegion: number; total: number };

export type ActivityStudyItem = {
  name: string | null;
  shortName: string | null;
  title: string | null;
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
  nucleusId: string | null;
  placeName: string;
  localityName: string | null;
  linkedHere: boolean;
  commentTags: string[];
  commentText: string | null;
  srpParticipants: number | null;
  facilitators: Roster;
  participants: Roster;
  currentStudyItem: ActivityStudyItem | null;
  completedStudyItems: ActivityStudyItem[];
};

const ROSTER = '{ people { individualId firstName familyName coFacilitator completed } others outsideRegion total }';
const ITEM = `name shortName title startDate endDate completed completedCount facilitators ${ROSTER} participants ${ROSTER}`;
const ACTIVITY = `
  id activityType title startDate endDate completed nucleusId placeName localityName linkedHere
  commentTags commentText srpParticipants facilitators ${ROSTER} participants ${ROSTER}
  currentStudyItem { ${ITEM} } completedStudyItems { ${ITEM} }
`;

// The group's neighbourhoods (the page's own first, as the card's "Including" totals) and their activities, running
// first. Each activity carries its nucleusId, so the list can group them.
export async function getActivityList(name: string, includeChildren: boolean): Promise<{ nuclei: { id: string; name: string }[]; activities: Activity[] } | null> {
  const query = `
    query ActivityList($name: String!, $includeChildren: Boolean!) {
      nucleus(name: $name) { group(includeChildren: $includeChildren) { nuclei { id name } activityList { ${ACTIVITY} } } }
    }
  `;
  const data = await request<{ nucleus: { group: { nuclei: { id: string; name: string }[]; activityList: Activity[] } } | null }>(query, { name, includeChildren });
  const group = data.nucleus?.group;
  return group ? { nuclei: group.nuclei, activities: group.activityList } : null;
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

// Kept in cluster-notebook only for now (step 3 sends it to SRP). Refusals: ACTIVITY_LINKED_BY_SRP,
// NUCLEUS_OTHER_CLUSTER, NOT_LINKED_HERE, NOT_FOUND, FORBIDDEN.
export async function linkActivity(activityId: string, nucleusId: string): Promise<Activity> {
  const query = `mutation LinkActivity($activityId: String!, $nucleusId: String!) { linkActivity(activityId: $activityId, nucleusId: $nucleusId) { ${ACTIVITY} } }`;
  return (await request<{ linkActivity: Activity }>(query, { activityId, nucleusId })).linkActivity;
}

export async function unlinkActivity(activityId: string): Promise<Activity> {
  const query = `mutation UnlinkActivity($activityId: String!) { unlinkActivity(activityId: $activityId) { ${ACTIVITY} } }`;
  return (await request<{ unlinkActivity: Activity }>(query, { activityId })).unlinkActivity;
}
