import { request } from './request';
import { NAMED_HOUSEHOLD_FIELDS, type Household } from './households';
import { ACTIVITY_COUNTS, NAMED_COUNTS_SELECTION, foldKinds, type ActivityTotals, type NamedCounts } from './nuclei';
import { NUCLEUS_PERSON_SELECTION, type NucleusPerson } from './people';
import type { AddressBook } from '@kalantar-bahai/activity-ui';

// A parent nucleus with its child neighbourhoods (issue #189). Confirmed with cluster-notebook 2026-11-30 (their #157):
// - children are the Neighborhood descendants the caller may read, walking through Neighborhoods only; a nucleus that
//   isn't a Neighborhood has childCount 0. childCount is set even with includeChildren: false (the switch label).
// - one row per person: where they live, else the first nucleus in `nuclei` where they aren't hidden; with
//   includeHidden a nucleus where they aren't hidden wins, so a hidden row shows only when every nucleus hides them.
// - hide and personal details follow the caller's rights on the row's own nucleus; edits use the row's nucleus.
// - a household belongs to the group nucleus where its contact lives.
// - estimates are the circle's hand-entered figures, summed over the nuclei: each is null when none is set.
// Confirmed with cluster-notebook 2026-12-28 (their #752, Q304): on an Area, a locality it includes whole counts by the
// locality's own population (byLocality); its nuclei's population is then not counted (populationCounted false).

export interface NucleusRef { id: string; name: string }
export type GroupPerson = NucleusPerson & { nucleus: NucleusRef };
export type GroupHousehold = Household & { nucleus: NucleusRef };
export type NucleusActivityTotals = { nucleus: NucleusRef } & Pick<ActivityTotals, 'devotionalGathering' | 'childrensClasses' | 'juniorYouthGroups' | 'studyCircles'>;
export const ESTIMATE_KEYS = [
  'population', 'households', 'connectedPopulation', 'connectedHouseholds', 'inConversation', 'inCommunityActivities',
  'protagonists', 'devotionalHosts', 'inEducationalActivities', 'educationalFacilitators', 'helpingOthers', 'accompanying',
] as const;
export type EstimateFigures = Record<(typeof ESTIMATE_KEYS)[number], number | null>;
export interface LocalityPopulation { localityId: string; name: string; population: number | null }
export interface NucleusGroup {
  childCount: number; nuclei: NucleusRef[];
  people?: GroupPerson[]; households?: GroupHousehold[];
  activities?: ActivityTotals & { byNucleus: NucleusActivityTotals[] };
  estimates?: {
    totals: EstimateFigures;
    byNucleus: { nucleus: NucleusRef; figures: EstimateFigures; populationCounted: boolean }[];
    byLocality: LocalityPopulation[];
  };
  // The "(x)" counts of named people over the group: this nucleus alone with includeChildren false (#193).
  namedCounts?: NamedCounts;
}

const REF = 'nucleus { id name }';
const KINDS = ['devotionalGathering', 'childrensClasses', 'juniorYouthGroups', 'studyCircles'].map(k => `${k} ${ACTIVITY_COUNTS}`).join(' ');
const FIGURES = ESTIMATE_KEYS.join(' ');

// Only the parts asked for are selected, so a list reads no more than it needs.
export async function getNucleusGroup(
  name: string, includeChildren: boolean, parts: { people?: boolean; households?: boolean; counts?: boolean; named?: boolean },
): Promise<NucleusGroup | null> {
  const selection = [
    'childCount nuclei { id name }',
    parts.people ? `people(includeHidden: true) { ${NUCLEUS_PERSON_SELECTION} ${REF} }` : '',
    parts.households ? `households { ${NAMED_HOUSEHOLD_FIELDS} ${REF} }` : '',
    parts.counts ? `activities { nucleiCounted ${KINDS} byNucleus { ${REF} ${KINDS} } }` : '',
    parts.counts ? `estimates { totals { ${FIGURES} } byNucleus { ${REF} figures { ${FIGURES} } populationCounted } byLocality { localityId name population } }` : '',
    parts.named ? NAMED_COUNTS_SELECTION : '',
  ].filter(Boolean).join(' ');
  const query = `
    query NucleusGroup($name: String!, $includeChildren: Boolean!) {
      nucleus(name: $name) { group(includeChildren: $includeChildren) { ${selection} } }
    }
  `;
  const data = await request<{ nucleus: { group: NucleusGroup } | null }>(query, { name, includeChildren });
  const group = data.nucleus?.group ?? null;
  // What waits for SRP counts at once (#563): cluster-notebook's waiting is folded into each figure here.
  const a = group?.activities;
  return group && a ? { ...group, activities: { ...foldKinds(a), byNucleus: a.byNucleus.map(r => foldKinds(r)) } } : group;
}


// Confirmed with cluster-notebook 2026-12-02 (their #181): the group's streets and buildings, each key once under its
// most used spelling, from the people whose details the caller may see (empty otherwise). Merges (stage 4b) feed it.
export async function getAddressBook(name: string, includeChildren: boolean): Promise<AddressBook | null> {
  const query = `
    query AddressBook($name: String!, $includeChildren: Boolean!) {
      nucleus(name: $name) { group(includeChildren: $includeChildren) { addressBook { streets { name key } buildings { name key } } } }
    }
  `;
  const data = await request<{ nucleus: { group: { addressBook: AddressBook } } | null }>(query, { name, includeChildren });
  return data.nucleus?.group.addressBook ?? null;
}
