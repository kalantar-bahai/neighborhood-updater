import { assemblyData, type Assembly, type AssemblyAnswer, type AssemblyChange } from '../assembly';
import type { NucleusBoundary, TownOutline } from '../boundaries';
import type { OpenablePlace } from '../homePlaces';
import type { PlaceData, PlacePatch } from '../place';
import type { PlaceCounts } from '../placeCounts';
import { placeData, type PlaceAnswer } from '../placeAnswer';
import { activityRow, familyRow, filterArgs, PAGE, personRow, type ListParams, type PlaceActivity, type PlaceActivityAnswer, type PlaceFamily, type PlaceFamilyAnswer, type PlacePerson, type PlacePersonAnswer } from '../placeLists';
import { request } from './request';
import { ACTIVITY_COUNTS, foldKinds } from './nuclei';
import { ACTIVITY_CHANGE, type ActivityChange } from './activities';
import { NAMED_HOUSEHOLD_FIELDS } from './households';
import { NUCLEUS_PERSON_SELECTION } from './people';
import { PERSON_NAME_SELECTION } from './types';

const ASSEMBLY = `canEdit members { individual { ${PERSON_NAME_SELECTION} inSrp } canOpenDetails offices { office title } sync { status code requestedAt } }`;

const PLACE = `
    id name type cluster { id name } groupOfClusters population populationSource households householdsSource
    roles { role heldAt { id } holders { roleId person { ${PERSON_NAME_SELECTION} inSrp } } }
    nuclei { id }
    localities { id name nucleiCount } narrative canEditFields canEditSpaces canAddPerson canEditActivities canStartFamily
    organization organizationSource contactEmail contactEmailSource contactPhone contactPhoneSource
    contactEmailSync { status code requestedAt } contactPhoneSync { status code requestedAt } canEditOrganization canEditContact
    assembly { ${ASSEMBLY} }
    clusterSrp { milestonePassed datePassedFirstMilestone datePassedSecondMilestone datePassedThirdMilestone isReservoirCluster
      childrenClassCoordinators juniorYouthGroupCoordinators studyCircleCoordinators areaTeachingCommittee geographicSize
      totalPopulation comments readAt }
    localitySrp { hasLocalFund conductsHomeVisits homesVisited electoralUnit county state localityCode comments readAt }
`;

// Confirmed with cluster-notebook 2026-12-19 (their #535): null when the place is unknown, archived, not a cluster or
// locality, or the caller may not open it. That is their own rule, by role and place, not canRead.
export async function getPlace(id: string): Promise<PlaceData | null> {
  const data = await request<{ place: PlaceAnswer | null }>(`query Place($id: String!) { place(id: $id) { ${PLACE} } }`, { id });
  return data.place && placeData(data.place);
}

// Our own values; of these only a contact goes to SRP, by cluster-notebook (#524) (agreed with cluster-notebook 2026-12-19, their #537, and 2026-12-20, their #550).
export async function updatePlace(id: string, input: PlacePatch): Promise<PlaceData> {
  return placeData((await request<{ updatePlace: PlaceAnswer }>(`mutation UpdatePlace($id: String!, $input: PlacePatch!) { updatePlace(id: $id, input: $input) { ${PLACE} } }`, { id, input })).updatePlace);
}

// One change to a locality's Assembly, answered with the whole of it as it now is (agreed with cluster-notebook
// 2026-12-19, their #537). Adding a member gives them the LSA role there; removing one ends it, with their offices.
export async function changeAssembly(c: AssemblyChange): Promise<Assembly | null> {
  const [vars, call, variables] = c.action === 'member'
    ? ['$individualId: String!, $offices: [MemberOfficeInput!]', 'setAssemblyMember(placeId: $id, individualId: $individualId, offices: $offices)', { individualId: c.individualId, offices: c.offices }]
    : ['$individualId: String!', 'removeAssemblyMember(placeId: $id, individualId: $individualId)', { individualId: c.individualId }];
  const data = await request<{ assembly: AssemblyAnswer | null }>(`mutation ChangeAssembly($id: String!, ${vars}) { assembly: ${call} { ${ASSEMBLY} } }`, { id: c.id, ...variables });
  return data.assembly && assemblyData(data.assembly);
}

// Every combination of the two switches at once, so changing one asks for nothing. Confirmed with cluster-notebook
// 2026-12-19: find a row by side and registered, not by its position; someone whose registration isn't known is in ALL only.
const TOTALS = ['devotionalGathering', 'childrensClasses', 'juniorYouthGroups', 'studyCircles'].map(k => `${k} ${ACTIVITY_COUNTS}`).join(' ');
export async function getPlaceCounts(id: string): Promise<PlaceCounts | null> {
  const data = await request<{ place: PlaceCounts | null }>(`query PlaceCounts($id: String!) { place(id: $id) {
    counts { side registered people families activitiesRunning inConversation inCommunityActivities protagonists devotionalHosts inEducationalActivities
      educationalFacilitators helpingOthers accompanying }
    feastAverage holyDayAverage
    everyone: activityTotals(side: EVERYONE) { ${TOTALS} } notInNucleus: activityTotals(side: NOT_IN_NUCLEUS) { ${TOTALS} }
  } }`, { id });
  // What waits for SRP counts at once (#563), on both sides.
  const p = data.place;
  return p && { ...p, ...(p.everyone ? { everyone: foldKinds(p.everyone) } : {}), ...(p.notInNucleus ? { notInNucleus: foldKinds(p.notInNucleus) } : {}) };
}

// The shapes of the nuclei in a place, a cluster's localities included (#497), for its map card. Confirmed with
// cluster-notebook 2026-12-20 (their #547): drawn ones first, then by name. With them the outline of the locality, or of
// each of the cluster's localities, where one is held (their #551). Null when there is no place to open.
export async function getPlaceBoundaries(id: string): Promise<{ boundaries: NucleusBoundary[]; outlines: TownOutline[] } | null> {
  // The place's own outline: a locality's town limits (#520), a cluster's border, its counties' merged into one (#540;
  // agreed with cluster-notebook 2026-12-20, their #568). A cluster's map no longer draws its localities' outlines.
  const { place } = await request<{ place: { boundaries: NucleusBoundary[]; outline: TownOutline | null } | null }>(
    `query PlaceBoundaries($id: String!) { place(id: $id) { boundaries { kind source name key geometry validFrom nuclei { id name } } outline { source name geometry validFrom } } }`, { id });
  return place && { boundaries: place.boundaries, outlines: place.outline ? [place.outline] : [] };
}

// The clusters and localities whose page the caller may open: clusters first, then localities, each by name.
export async function getOpenablePlaces(): Promise<OpenablePlace[]> {
  return (await request<{ openablePlaces: OpenablePlace[] }>('query OpenablePlaces { openablePlaces { id name type cluster { id name } } }', {})).openablePlaces;
}

// One page of a place's people, families or activities (their #536), with the total for what was asked. Null when there
// is no place to open. Activities don't follow `registered`: it describes people.
const LISTS = {
  people: {
    args: 'side: $side, registered: $registered, search: $search, sort: $sort, filter: $filter, ageCategory: $ageCategory, ',
    vars: '$registered: RegisteredFilter!, $search: String, $sort: PlacePeopleSort!, $filter: String, $ageCategory: AgeCategory, ',
    // A nucleus's row (NucleusPerson), so the one People card shows both (#542).
    rows: `people { ${NUCLEUS_PERSON_SELECTION} nucleus { name } isRegistered canOpenDetails }`,
  },
  families: {
    args: 'side: $side, registered: $registered, search: $search, sort: $sort, filter: $filter, ageCategory: $ageCategory, ',
    vars: '$registered: RegisteredFilter!, $search: String, $sort: PlaceFamilySort!, $filter: String, $ageCategory: AgeCategory, ',
    rows: `families { ${NAMED_HOUSEHOLD_FIELDS} canChange nucleus { name } }`,
  },
  activities: {
    args: 'side: $side, finished: $finished, activityType: $activityType, ', vars: '$finished: Boolean!, $activityType: String, ',
    rows: `activities { id title startDate endDate startDatePrecision endDatePrecision completed nucleusId placeName currentStudyItem { startDate startDatePrecision }
      participants { total } facilitators { people { firstName familyName } } }`,
  },
};

type ListAnswer = { total: number; people?: PlacePersonAnswer[]; families?: PlaceFamilyAnswer[]; activities?: PlaceActivityAnswer[] };

export async function getPlaceList(p: ListParams): Promise<{ total: number; rows: (PlacePerson | PlaceFamily | PlaceActivity)[] } | null> {
  const { args, vars, rows } = LISTS[p.kind];
  // cluster-notebook clamps limit to 1–100 (confirmed 2026-12-20): a count reads one row and its total.
  const shared = { id: p.id, side: p.side, offset: p.offset, limit: p.countOnly ? 1 : PAGE };
  const data = await request<{ place: { list: ListAnswer } | null }>(
    `query PlaceList($id: String!, $side: PlaceSide!, ${vars}$offset: Int!, $limit: Int!) { place(id: $id) {
      list: ${p.kind}(${args}offset: $offset, limit: $limit) { total ${rows} }
    } }`,
    p.kind === 'activities' ? { ...shared, finished: p.finished, activityType: p.type } : { ...shared, registered: p.registered, search: p.search || null, sort: p.sort, ...filterArgs(p) });
  const list = data.place?.list;
  if (!list) return null;
  return { total: list.total, rows: [...(list.people ?? []).map(personRow), ...(list.families ?? []).map(familyRow), ...(list.activities ?? []).map(activityRow)] };
}

// What a place's list of one kind of activity needs besides the activities (#538; cluster-notebook #564, confirmed
// 2026-12-20): the new ones waiting for SRP (a cluster's are all its localities'), whether the caller may add or change
// them, and whether people not in SRP may be added. Null when there is no place to open.
export async function getPlaceActivityMeta(id: string): Promise<{ pendingCreates: ActivityChange[]; createAllowed: boolean; peopleNotInSrpAllowed: boolean } | null> {
  const { place } = await request<{ place: { pendingActivityCreates: ActivityChange[]; canEditActivities: boolean; activityPeopleNotInSrpAllowed: boolean } | null }>(
    `query PlaceActivityMeta($id: String!) { place(id: $id) { pendingActivityCreates { ${ACTIVITY_CHANGE} } canEditActivities activityPeopleNotInSrpAllowed } }`, { id });
  return place && { pendingCreates: place.pendingActivityCreates, createAllowed: place.canEditActivities === true, peopleNotInSrpAllowed: place.activityPeopleNotInSrpAllowed === true };
}
