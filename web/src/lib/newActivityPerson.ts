// The place a nucleus stands for when someone is put there (moves, Edit details' and Add person's Neighborhood).
import type { PlaceSummary } from './clusterNotebook/types';

// Where they are placed: the nucleus's own place when it has a locality (a neighbourhood's setting, or a locality),
// otherwise (an Area, or a nucleus at the cluster) the form asks which locality.
export function placeFor(location: PlaceSummary | null): { kind: 'here'; locationId: string } | { kind: 'ask' } {
  return location && location.locality && (location.type === 'SETTING' || location.type === 'LOCALITY')
    ? { kind: 'here', locationId: location.id }
    : { kind: 'ask' };
}
