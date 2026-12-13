import type { NucleusSummary } from '@/types';
import type { LocalityOption } from './clusterNotebook';
import { NEW_NUCLEUS_TYPES, type NewNucleusType } from './srp';

// What a "+ Add" already knows from where it was tapped (owner, 2026-11-27): a cluster bar gives the cluster, a
// locality bar the locality too, a parent the parent and its locality. The new-nucleus form shows these fixed.
// parentId goes with parent: createNucleus takes the parent by id.
// localityId: the locality's id when the Home list knows it, so the form shows it at once instead of waiting
// for the cluster's list of localities (#179).
export type CreatePreset = { cluster: string; locality?: string; localityId?: string; parent?: string; parentId?: string };

// A child of `parentName`: its cluster, and its locality (a Neighborhood child belongs in the parent's Locality;
// until the child is in SRP its residents are reported at the parent's place, only when both share a Locality.
// Confirmed with cluster-notebook 2026-11-27). A parent with no locality leaves the choice to the user.
export function childPreset(rows: NucleusSummary[], parentName: string): CreatePreset | null {
  const parent = rows.find(r => r.nucleus === parentName);
  if (!parent) return null;
  const locality = (parent.locality || '').trim();
  const preset: CreatePreset = { cluster: parent.cluster, parent: parentName, parentId: parent.id };
  if (locality) {
    preset.locality = locality;
    if (parent.localityId) preset.localityId = parent.localityId;
  }
  return preset;
}

// "+ Add" on a locality bar: its id when the cluster's nuclei with that locality name all agree on one (names
// can repeat, cluster-notebook #41; with two or none known, the form loads the list as before).
export function localityPreset(rows: NucleusSummary[], cluster: string, locality: string): CreatePreset {
  const ids = new Set(rows.filter(r => r.cluster === cluster && r.locality === locality).map(r => r.localityId));
  const preset: CreatePreset = { cluster, locality };
  if (ids.size === 1) { const [id] = ids; if (id) preset.localityId = id; }
  return preset;
}

// The Locality a nucleus's place is in: a Setting's parent Locality, or the Locality itself; '' otherwise.
export function localityIdOf(location: { type: string; id: string; localityId: string | null } | null | undefined): string {
  if (location?.type === 'SETTING') return location.localityId ?? '';
  if (location?.type === 'LOCALITY') return location.id;
  return '';
}

// The locality's id when exactly one in the cluster has that name. Names aren't unique (cluster-notebook #41), so
// with none or several the form leaves the choice to the user.
export function presetLocalityId(localities: LocalityOption[], name: string | undefined): string {
  if (!name) return '';
  const matches = localities.filter(l => l.name === name);
  return matches.length === 1 ? matches[0].id : '';
}

// The form's locality: its name, and whether it is fixed (shown, not chosen). A preset with an id shows at once;
// a preset name without one is fixed once the list has picked it (presetLocalityId).
export function formLocality(preset: CreatePreset | undefined, localities: LocalityOption[], localityId: string): { name: string; fixed: boolean } {
  const chosen = localities.find(l => l.id === localityId);
  const fromPreset = !!preset?.localityId && localityId === preset.localityId;
  const name = chosen?.name ?? (fromPreset ? preset?.locality ?? '' : '');
  const fixed = !!preset?.locality && (fromPreset || (!!chosen && chosen.name === preset.locality));
  return { name, fixed };
}

// Create needs a name and a cluster; a Neighborhood also a locality (a Network or Population may sit at the cluster,
// #197). Only "Create in SRP" (Neighborhoods only) waits for the localities list, which the name check reads.
export function canCreateNucleus(f: { name: string; cluster: string; locality: string; creating: boolean; createInSrp: boolean; clash: string | null; namesChecked: boolean; nucleusType?: string }): boolean {
  const neighborhood = (f.nucleusType ?? 'Neighborhood') === 'Neighborhood';
  if (!f.name.trim() || !f.cluster.trim() || (neighborhood && !f.locality) || f.creating) return false;
  return !neighborhood || !f.createInSrp || (f.namesChecked && !f.clash);
}

// Where the new nucleus is placed: a Neighborhood at its locality; a Network or Population at the locality its "+ Add"
// fixed, else the cluster; an Area always at the cluster. A locality chosen before switching the type isn't sent.
export function createPlace(f: { nucleusType: string; localityFixed: boolean; locality: string; localityId: string }): { locality: string; localityId: string } {
  const here = f.nucleusType === 'Neighborhood' || (f.localityFixed && f.nucleusType !== 'Area');
  return here ? { locality: f.locality, localityId: f.localityId } : { locality: '', localityId: '' };
}

// The types a "+ Add" offers: an Area (#199) sits at the cluster, so it's offered from the cluster's own "+ Add" and
// from Home's top "+ Add" (no preset: the form picks the cluster; owner, 2026-12-13), never from a locality or a parent.
export function newNucleusTypes(preset: CreatePreset | undefined): NewNucleusType[] {
  const atCluster = !preset || (!preset.locality && !preset.parent);
  return atCluster ? [...NEW_NUCLEUS_TYPES, 'Area'] : NEW_NUCLEUS_TYPES;
}
