import type { NucleusSummary } from '@/types';

// Home's clusters and localities, and which of them open a page of their own (#495). Browser-safe: no server imports.
// Confirmed with cluster-notebook 2026-12-19 (their #535): openablePlaces is what the user may open; canRead isn't.
export type OpenablePlace = { id: string; name: string; type: 'CLUSTER' | 'LOCALITY'; cluster: { id: string; name: string } };

// The page of a cluster, or of a locality in it; null when the user may not open it.
export function placeIdFor(places: OpenablePlace[], cluster: string, locality?: string): string | null {
  const found = places.find(p => p.cluster.name === cluster
    && (locality === undefined ? p.type === 'CLUSTER' : p.type === 'LOCALITY' && p.name === locality));
  return found?.id ?? null;
}

// A cluster's localities by name: those with a nucleus on the list, and those the user can open without one.
export function localityNames(listed: string[], places: OpenablePlace[], cluster: string): string[] {
  const openable = places.filter(p => p.type === 'LOCALITY' && p.cluster.name === cluster).map(p => p.name);
  return [...new Set([...listed, ...openable])].sort((a, b) => a.localeCompare(b));
}

type HomeCluster = { name: string; rows: NucleusSummary[] };

// Grouping, then cluster, then its nuclei, each by name. A cluster the user only has a place in has no grouping here.
export function homeClusters(rows: NucleusSummary[], places: OpenablePlace[]): { grouping: string; clusters: HomeCluster[] }[] {
  const groupings = new Map<string, Map<string, NucleusSummary[]>>();
  const clusterRows = (grouping: string, cluster: string) => {
    const g = (grouping || '').trim() || 'Unspecified', c = (cluster || '').trim() || 'Unspecified';
    const clusters = groupings.get(g) ?? new Map<string, NucleusSummary[]>();
    groupings.set(g, clusters);
    const list = clusters.get(c) ?? [];
    clusters.set(c, list);
    return list;
  };
  rows.forEach(r => clusterRows(r.grouping, r.cluster).push(r));
  const known = new Set(rows.map(r => (r.cluster || '').trim()));
  places.filter(p => !known.has(p.cluster.name)).forEach(p => clusterRows('', p.cluster.name));
  const byKey = <T>(m: Map<string, T>) => [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  return byKey(groupings).map(([grouping, clusters]) => ({
    grouping,
    clusters: byKey(clusters).map(([name, list]) => ({ name, rows: list.sort((a, b) => a.nucleus.localeCompare(b.nucleus)) })),
  }));
}

// With one nucleus and nothing else to open, Home has nothing to choose between.
export function opensOneNucleus(nuclei: number, places: number): boolean {
  return nuclei === 1 && places === 0;
}
