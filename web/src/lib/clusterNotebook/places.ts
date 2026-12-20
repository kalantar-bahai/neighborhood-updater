import type { PlaceData } from '../place';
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
