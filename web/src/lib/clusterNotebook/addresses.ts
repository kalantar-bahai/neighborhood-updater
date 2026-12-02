import { request } from './request';

// Which nucleus an address is in (#203, owner-approved 2026-12-01). Agreed with cluster-notebook 2026-12-01: people
// placed in the cluster, grouped by address and nucleus, the words matched in any order and any case. Only addresses
// of people the caller may edit are matched (the pickers' rule); nucleus is null for people at a Locality or the
// Cluster, with placeName saying where.
export interface AddressHit { address: string; nucleus: { id: string; name: string } | null; placeName: string; peopleCount: number }

export async function searchAddresses(clusterName: string, search: string, limit: number): Promise<AddressHit[]> {
  const query = `
    query AddressSearch($clusterName: String!, $search: String!, $limit: Int) {
      addressSearch(clusterName: $clusterName, search: $search, limit: $limit) { address nucleus { id name } placeName peopleCount }
    }
  `;
  const data = await request<{ addressSearch: AddressHit[] }>(query, { clusterName, search, limit });
  return data.addressSearch;
}

// Stage 4b, confirmed with cluster-notebook 2026-12-02 (their #183). Merges (Administrator/CSO of the cluster): one
// spelling folds into another for grouping and suggestions only, never changing an address; they stay flat.
export type AddressNameKind = 'STREET' | 'BUILDING';
export interface AddressAlias { kind: AddressNameKind; aliasName: string; aliasKey: string; name: string; key: string }
// Where an address is: the latest recorded, shared by everyone at the same building, or the same street and number.
export interface AddressLocation { lat: number; lng: number; accuracy: number; recordedAt: string }

const ALIAS = 'kind aliasName aliasKey name key';

export async function addressAliases(clusterName: string): Promise<AddressAlias[]> {
  const query = `
    query AddressAliases($clusterName: String!) {
      addressAliases(clusterName: $clusterName) { ${ALIAS} }
    }
  `;
  return (await request<{ addressAliases: AddressAlias[] }>(query, { clusterName })).addressAliases;
}

// alias and name as typed ("Elmwood St" into "Elm Street").
export async function mergeAddressNames(clusterName: string, kind: AddressNameKind, alias: string, name: string): Promise<AddressAlias> {
  const mutation = `
    mutation MergeAddressNames($clusterName: String!, $kind: AddressNameKind!, $alias: String!, $name: String!) {
      mergeAddressNames(clusterName: $clusterName, kind: $kind, alias: $alias, name: $name) { ${ALIAS} }
    }
  `;
  return (await request<{ mergeAddressNames: AddressAlias }>(mutation, { clusterName, kind, alias, name })).mergeAddressNames;
}

// False when there was no such merge.
export async function unmergeAddressNames(clusterName: string, kind: AddressNameKind, alias: string): Promise<boolean> {
  const mutation = `
    mutation UnmergeAddressNames($clusterName: String!, $kind: AddressNameKind!, $alias: String!) {
      unmergeAddressNames(clusterName: $clusterName, kind: $kind, alias: $alias)
    }
  `;
  return (await request<{ unmergeAddressNames: boolean }>(mutation, { clusterName, kind, alias })).unmergeAddressNames;
}

// For whoever may edit the person. ADDRESS_NOT_RECOGNISED when the address names no building and no street with a number.
export async function recordLocation(individualId: string, lat: number, lng: number, accuracy: number): Promise<AddressLocation> {
  const mutation = `
    mutation RecordLocation($individualId: String!, $lat: Float!, $lng: Float!, $accuracy: Float!) {
      recordLocation(individualId: $individualId, lat: $lat, lng: $lng, accuracy: $accuracy) { lat lng accuracy recordedAt }
    }
  `;
  return (await request<{ recordLocation: AddressLocation }>(mutation, { individualId, lat, lng, accuracy })).recordLocation;
}
