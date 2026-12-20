import type { OpenablePlace } from '../homePlaces';
import type { PlaceData } from '../place';
import type { PlaceCountRow } from '../placeCounts';
import { placeData, type PlaceAnswer } from '../placeAnswer';
import { request } from './request';
import { PERSON_NAME_SELECTION } from './types';

// Confirmed with cluster-notebook 2026-12-19 (their #535): null when the place is unknown, archived, not a cluster or
// locality, or the caller may not open it. That is their own rule, by role and place, not canRead.
export async function getPlace(id: string): Promise<PlaceData | null> {
  const data = await request<{ place: PlaceAnswer | null }>(`query Place($id: String!) { place(id: $id) {
    id name type cluster { id name } groupOfClusters population populationSource households householdsSource
    roles { role holders { person { ${PERSON_NAME_SELECTION} } } }
    nuclei { id }
    localities { id name nucleiCount }
    clusterSrp { milestonePassed datePassedFirstMilestone datePassedSecondMilestone datePassedThirdMilestone isReservoirCluster
      childrenClassCoordinators juniorYouthGroupCoordinators studyCircleCoordinators areaTeachingCommittee geographicSize
      totalPopulation comments readAt }
    localitySrp { hasLocalFund conductsHomeVisits homesVisited comments readAt }
  } }`, { id });
  return data.place && placeData(data.place);
}

// Every combination of the two switches at once, so changing one asks for nothing. Confirmed with cluster-notebook
// 2026-12-19: find a row by side and registered, not by its position; someone whose registration isn't known is in ALL only.
export async function getPlaceCounts(id: string): Promise<PlaceCountRow[] | null> {
  const data = await request<{ place: { counts: PlaceCountRow[] } | null }>(`query PlaceCounts($id: String!) { place(id: $id) {
    counts { side registered inConversation inCommunityActivities protagonists devotionalHosts inEducationalActivities
      educationalFacilitators helpingOthers accompanying }
  } }`, { id });
  return data.place && data.place.counts;
}

// The clusters and localities whose page the caller may open: clusters first, then localities, each by name.
export async function getOpenablePlaces(): Promise<OpenablePlace[]> {
  return (await request<{ openablePlaces: OpenablePlace[] }>('query OpenablePlaces { openablePlaces { id name type cluster { id name } } }', {})).openablePlaces;
}
