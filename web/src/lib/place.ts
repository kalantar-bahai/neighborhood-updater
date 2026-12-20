import type { Assembly } from './assembly';
import type { SourceNote } from './sourceNote';

// A locality's or cluster's page (#492, #493). Browser-safe: no server imports.

export type PlaceRole = 'abm' | 'abm-assistant' | 'cso' | 'cic' | 'atc';
// The roles given on a place's page (#496): cluster-notebook's name for each, and where it is held. An ABM serves the
// whole cluster, so it is given there from a locality's page too (confirmed with cluster-notebook 2026-12-19).
export type AssignedHere = 'abm' | 'abm-assistant';
export const ASSIGNED_HERE: { role: AssignedHere; name: string; atCluster: boolean }[] = [
  { role: 'abm', name: 'ABM', atCluster: true }, { role: 'abm-assistant', name: 'abm-assistant', atCluster: false }];
// One person holding a role. at: the place it is held at, a locality's cluster or the place itself.
export type PlaceHolder = { role: PlaceRole; at: string; roleId: string; id: string; name: string; inSrp: boolean };

export type PlaceFact = { label: string; value: string };

// What /api/place answers. Null means not recorded; it shows empty, never as 0.
export type PlaceData = {
  id: string;
  type: 'CLUSTER' | 'LOCALITY';
  name: string;
  cluster: { id: string; name: string };
  grouping: string | null;
  population: number | null;
  // Where a figure came from, when not entered here; SRP's population shows until ours is entered.
  populationNote: SourceNote | null;
  households: number | null;
  householdsNote: SourceNote | null;
  roles: Partial<Record<PlaceRole, string[]>>;
  holders?: PlaceHolder[];
  // The nuclei whose own place is this one: on a cluster, only those at the cluster itself.
  nucleusIds: string[];
  localities: { id: string; name: string; nuclei: number }[];
  // A locality's Assembly (#496); null or left out for a cluster.
  assembly?: Assembly | null;
  // What SRP holds, read only; null when SRP has not been read for this place.
  srp: { readAt: string; comments: string | null; facts: PlaceFact[] } | null;
};

type IdentityField = { label: string; value: string; note?: SourceNote | null; role?: PlaceRole };

const figure = (n: number | null) => (n === null ? '' : n.toLocaleString('en-US'));

// "NC-1" and "Example" from "NC-1 Example": the code is the name's first word (confirmed with cluster-notebook
// 2026-09-13), the rest is the name.
export function clusterNameParts(name: string): { code: string; name: string } {
  const [code = '', ...rest] = name.trim().split(/\s+/);
  return { code, name: rest.join(' ') || code };
}

const ROLE_LABELS: [PlaceRole, string][] = [['abm', 'ABM'], ['abm-assistant', 'ABM Assistant'], ['cso', 'CSO'], ['cic', 'CIC'], ['atc', 'ATC']];
const CLUSTER_ONLY: PlaceRole[] = ['cso', 'cic', 'atc'];

// The Identity card's fields, in order.
export function placeIdentity(p: PlaceData): IdentityField[] {
  const isCluster = p.type === 'CLUSTER';
  const parts = clusterNameParts(p.name);
  return [
    ...(isCluster
      ? [{ label: 'Cluster', value: parts.name }, { label: 'Cluster Code', value: parts.code }, { label: 'Grouping', value: p.grouping ?? '' }]
      : [{ label: 'Locality', value: p.name }, { label: 'Cluster', value: p.cluster.name }]),
    { label: 'Total Population', value: figure(p.population), note: p.populationNote },
    { label: 'Total Households', value: figure(p.households), note: p.householdsNote },
    ...ROLE_LABELS.filter(([role]) => isCluster || !CLUSTER_ONLY.includes(role)).map(([role, label]) => ({ label, role, value: (p.roles[role] ?? []).join(', ') })),
  ];
}

// The SRP card's title. The averages that will give it the locality's full title come with the gatherings (#496).
export function srpCardTitle(p: PlaceData): string {
  return p.type === 'CLUSTER' ? 'Milestones and coordinators' : 'Fund and home visits';
}

// "From SRP, Dec 19, 2026", the day by this device's clock.
export function srpReadLine(readAt: string): string {
  return `From SRP, ${new Date(readAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

export function nucleiLabel(n: number): string {
  return `${n} ${n === 1 ? 'nucleus' : 'nuclei'}`;
}
