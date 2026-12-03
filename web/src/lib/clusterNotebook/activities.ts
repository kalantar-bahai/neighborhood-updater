// Activities (children's classes, junior youth groups, study circles) and their rosters, read only, plus an admin's
// link of an activity to a nucleus (#257, step 1).
// Confirmed with cluster-notebook 2026-12-03 (their #219): the shape below. `title` is composed by cluster-notebook
// ("<current grade/text/book>, <locality>"); a roster's total = people + others + outsideRegion, where `others` are
// hidden, not readable or not in our records. The list comes running first, then newest start.

export type ActivityTypeCode = 'cc' | 'jyg' | 'sc';

export type RosterPerson = {
  individualId: string;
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
