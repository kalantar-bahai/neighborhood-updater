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
