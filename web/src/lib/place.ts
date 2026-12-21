import type { Assembly } from './assembly';
import type { ContactSync } from './contactSync';
import type { PlaceShow } from './nucleusUrl';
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
  // What SRP says of where a locality is (#526, #528), read only: only what it gives, so empty until it has been read.
  srpIdentity?: PlaceFact[];
  // A locality's only (#519). A value of SRP's shows, with its note, until ours is entered.
  organization?: Organization | null;
  organizationNote?: SourceNote | null;
  contactEmail?: string | null;
  contactEmailNote?: SourceNote | null;
  contactEmailSync?: ContactSync | null;
  contactPhone?: string | null;
  contactPhoneNote?: SourceNote | null;
  contactPhoneSync?: ContactSync | null;
  // cluster-notebook's own rules, apart: an Assembly's member changes the contact but not the organization.
  canEditOrganization?: boolean;
  canEditContact?: boolean;
  // A locality's Assembly (#496); null or left out for a cluster.
  assembly?: Assembly | null;
  // Whether the user may add and record gatherings here (#496): cluster-notebook's own rule.
  canEditSpaces?: boolean;
  narrative?: string | null;
  // Whether the user may edit the population, households and narrative (#496): cluster-notebook's own rule.
  canEditFields?: boolean;
  // Whether + Add person is offered (#538; cluster-notebook #564).
  canAddPerson?: boolean;
  // Whether a family may be started here among people in no nucleus (#538).
  canStartFamily?: boolean;
  // Whether its activities may be added and changed here (#538): Administrators and CSOs.
  canEditActivities?: boolean;
  // What SRP holds, read only; null when SRP has not been read for this place.
  srp: { readAt: string; comments: string | null; facts: PlaceFact[] } | null;
};

// What a locality is organized as (#519). Null until chosen here or given by SRP.
export type Organization = 'ASSEMBLY' | 'REGISTERED_GROUP' | 'NONE';
export const ORGANIZATIONS: [Organization, string][] = [['ASSEMBLY', 'Assembly'], ['REGISTERED_GROUP', 'Registered group'], ['NONE', 'None']];
export function organizationLabel(o: string | null | undefined): string { return ORGANIZATIONS.find(([key]) => key === o)?.[1] ?? ''; }

// Asked before saving an organization that hides the Assembly card while it has members; null when there is nothing to say.
export function hiddenMembersQuestion(next: Organization | null, members: number): string | null {
  if (next === 'ASSEMBLY' || members === 0) return null;
  return `The Assembly's ${members === 1 ? '1 member stays recorded and keeps' : `${members} members stay recorded and keep`} their access while its card is hidden. Continue?`;
}

// The fields a locality's Identity card edits.
export type IdentityEdit = 'organization' | 'contactEmail' | 'contactPhone';
// fromSrp: shown with SRP's green dot (#532).
type IdentityField = { label: string; value: string; role?: PlaceRole; edit?: IdentityEdit; fromSrp?: boolean };

// The fields a place's page edits (#496, #519): only a contact goes to SRP (#524). Left out is unchanged; null clears ours,
// and SRP's organization, if any, shows again.
export type PlacePatch = {
  population?: number | null; households?: number | null; narrative?: string | null;
  organization?: Organization | null; contactEmail?: string | null; contactPhone?: string | null;
};

// Null for anything that isn't clearly an edit.
export function placePatch(body: unknown): { id: string; patch: PlacePatch } | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.id !== 'string' || !b.id) return null;
  const patch: PlacePatch = {};
  for (const key of ['population', 'households'] as const) {
    const n = b[key];
    if (n === undefined) continue;
    if (n !== null && !(typeof n === 'number' && Number.isInteger(n) && n >= 0)) return null;
    patch[key] = n;
  }
  if (b.narrative !== undefined) {
    if (b.narrative !== null && typeof b.narrative !== 'string') return null;
    patch.narrative = b.narrative;
  }
  if (b.organization !== undefined) {
    const known = ORGANIZATIONS.find(([key]) => key === b.organization)?.[0];
    if (b.organization !== null && !known) return null;
    patch.organization = known ?? null;
  }
  for (const key of ['contactEmail', 'contactPhone'] as const) {
    const value = b[key];
    if (value === undefined) continue;
    if (value !== null && typeof value !== 'string') return null;
    patch[key] = value?.trim() || null;
  }
  return Object.keys(patch).length ? { id: b.id, patch } : null;
}

// A figure as typed: null when blank, undefined when it isn't a whole number.
export function figureTyped(text: string): number | null | undefined {
  const t = text.trim().replaceAll(',', '');
  return t === '' ? null : /^\d+$/.test(t) ? Number(t) : undefined;
}

const figure = (n: number | null) => (n === null ? '' : n.toLocaleString('en-US'));

// "NC-1" and "Example" from "NC-1 Example": the code is the name's first word (confirmed with cluster-notebook
// 2026-09-13), the rest is the name.
export function clusterNameParts(name: string): { code: string; name: string } {
  const [code = '', ...rest] = name.trim().split(/\s+/);
  return { code, name: rest.join(' ') || code };
}

const ROLE_LABELS: [PlaceRole, string][] = [['abm', 'ABM'], ['abm-assistant', 'ABM Assistant'], ['cso', 'CSO'], ['cic', 'CIC'], ['atc', 'ATC']];
const CLUSTER_ONLY: PlaceRole[] = ['cso', 'cic', 'atc'];

// The whole place's own figures, so shown only with everyone in it, not beside part of its people (#518).
export type PlaceTotalKey = 'population' | 'households';
export function showsTotals(show: PlaceShow): boolean { return show.side === 'EVERYONE' && show.registered === 'ALL'; }
export function placeTotal(p: PlaceData, key: PlaceTotalKey): { value: string; note: SourceNote | null } {
  return { value: figure(p[key]), note: key === 'population' ? p.populationNote : p.householdsNote };
}

// The Identity card's fields, in order.
export function placeIdentity(p: PlaceData): IdentityField[] {
  const isCluster = p.type === 'CLUSTER';
  const parts = clusterNameParts(p.name);
  return [
    ...(isCluster
      ? [{ label: 'Cluster', value: parts.name }, { label: 'Cluster Code', value: parts.code }, { label: 'Grouping', value: p.grouping ?? '' }]
      : [
        // Not its cluster: that is in the page header (#532).
        { label: 'Locality', value: p.name },
        ...(p.srpIdentity ?? []).map(f => ({ ...f, fromSrp: true })),
        { label: 'Organization', value: organizationLabel(p.organization), edit: 'organization' as const },
        { label: 'Contact Email', value: p.contactEmail ?? '', edit: 'contactEmail' as const },
        { label: 'Contact Phone', value: p.contactPhone ?? '', edit: 'contactPhone' as const },
      ]),
    ...ROLE_LABELS.filter(([role]) => isCluster || !CLUSTER_ONLY.includes(role)).map(([role, label]) => ({ label, role, value: (p.roles[role] ?? []).join(', ') })),
  ];
}

// The SRP card's title. A locality's also has the averages of its gatherings, which are ours.
export function srpCardTitle(p: PlaceData): string {
  return p.type === 'CLUSTER' ? 'Milestones and coordinators' : 'Feast, Fund and Holy Days';
}

// "From SRP, Dec 19, 2026", the day by this device's clock.
export function srpReadLine(readAt: string): string {
  return `From SRP, ${new Date(readAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

export function nucleiLabel(n: number): string {
  return `${n} ${n === 1 ? 'nucleus' : 'nuclei'}`;
}
