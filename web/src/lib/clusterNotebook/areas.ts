import { request } from './request';

// What an Area includes (#550). Confirmed with cluster-notebook 2026-12-22 (their #595, PR #597):
// - an Area *includes* nuclei; it doesn't parent them. Each included nucleus keeps its own parent and counts up only
//   through it. `includes.nuclei` are those the caller may read, by name; `others` counts the rest. parentName is shown
//   even when the caller can't read the parent; locality is null when it has none. Empty for a nucleus not an Area.
// - includeCandidates: the nuclei the caller may add now (editable by them, in the Area's locality or, for a cluster
//   Area, its cluster; not an Area; not included yet). Empty when they can't edit the Area.
// - addAreaIncludes is all or none (one already included is ignored); removeAreaIncludes ignores one not included.
//   Refusals: NOT_FOUND, NOT_AN_AREA, FORBIDDEN; adding also AREA_IN_AREA, OTHER_CLUSTER, NOT_IN_AREA_PLACE, each with
//   extensions.nucleusId naming the nucleus refused.
// The candidates are read on their own (getIncludeCandidates), only when the picker opens: their search is the bigger
// one, and its failing must not hide what the Area includes (owner's report after #555).
// Confirmed with cluster-notebook 2026-12-28 (their #742, PR #743, live at cc3ec78; na #626): a cluster Area may also
// include whole localities of its cluster, kept live. includedLocalities { id name nucleusCount peopleNotInNucleus };
// localityCandidates { id name } (empty for anyone who may not link localities). add/removeAreaLocalities are all or
// none; refusals NOT_FOUND, NOT_AN_AREA, FORBIDDEN, AREA_IN_LOCALITY, NOT_A_LOCALITY, OTHER_CLUSTER. The Area's people,
// lists and counts then cover the whole localities on cluster-notebook's side.
export interface Included { id: string; name: string; parentName: string | null; locality: string | null }
export interface IncludedLocality { id: string; name: string; nucleusCount: number; peopleNotInNucleus: number }
export interface LocalityCandidate { id: string; name: string }
export interface IncludeCandidates { nuclei: Included[]; localities: LocalityCandidate[] }
export interface AreaIncludes { id: string; includes: { nuclei: Included[]; others: number; localities: IncludedLocality[] } }

const INCLUDED = 'id name parentName locality';

export async function getAreaIncludes(name: string): Promise<AreaIncludes | null> {
  const query = `query AreaIncludes($name: String!) {
    nucleus(name: $name) { id includes { nuclei { ${INCLUDED} } others } includedLocalities { id name nucleusCount peopleNotInNucleus } }
  }`;
  type Raw = { id: string; includes: { nuclei: Included[]; others: number }; includedLocalities: IncludedLocality[] | null };
  const n = (await request<{ nucleus: Raw | null }>(query, { name })).nucleus;
  return n ? { id: n.id, includes: { ...n.includes, localities: n.includedLocalities ?? [] } } : null;
}

export async function getIncludeCandidates(name: string): Promise<IncludeCandidates | null> {
  const query = `query AreaIncludeCandidates($name: String!) {
    nucleus(name: $name) { includeCandidates { ${INCLUDED} } localityCandidates { id name } }
  }`;
  type Raw = { includeCandidates: Included[]; localityCandidates: LocalityCandidate[] | null };
  const n = (await request<{ nucleus: Raw | null }>(query, { name })).nucleus;
  return n ? { nuclei: n.includeCandidates, localities: n.localityCandidates ?? [] } : null;
}

async function change(field: 'addAreaIncludes' | 'removeAreaIncludes', areaId: string, nucleusIds: string[]): Promise<void> {
  const query = `mutation ${field[0].toUpperCase()}${field.slice(1)}($areaId: String!, $nucleusIds: [String!]!) {
    ${field}(areaId: $areaId, nucleusIds: $nucleusIds) { id }
  }`;
  await request(query, { areaId, nucleusIds });
}

export const addAreaIncludes = (areaId: string, nucleusIds: string[]) => change('addAreaIncludes', areaId, nucleusIds);
export const removeAreaIncludes = (areaId: string, nucleusIds: string[]) => change('removeAreaIncludes', areaId, nucleusIds);

async function changeLocalities(field: 'addAreaLocalities' | 'removeAreaLocalities', areaId: string, localityIds: string[]): Promise<void> {
  const query = `mutation ${field[0].toUpperCase()}${field.slice(1)}($areaId: String!, $localityIds: [String!]!) {
    ${field}(areaId: $areaId, localityIds: $localityIds) { id }
  }`;
  await request(query, { areaId, localityIds });
}

export const addAreaLocalities = (areaId: string, localityIds: string[]) => changeLocalities('addAreaLocalities', areaId, localityIds);
export const removeAreaLocalities = (areaId: string, localityIds: string[]) => changeLocalities('removeAreaLocalities', areaId, localityIds);
