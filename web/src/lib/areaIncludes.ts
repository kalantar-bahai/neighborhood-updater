import type { AreaCounty, Included, IncludedLocality, LocalityCandidate } from './clusterNotebook';
import { localityValue } from '@kalantar-bahai/activity-ui';

// Where an included nucleus really sits (#550, "A - N (in A)"): its parent, else its locality.
export function includeWhere(i: Included): string | null {
  return i.parentName ?? i.locality;
}

export type PickerRow = Included & { ticked: boolean };

// The Change picker: what the Area includes (ticked) and what the user may add (from cluster-notebook), by name.
// A query keeps the names containing it, in any case.
export function pickerRows(included: Included[], candidates: Included[], query: string): PickerRow[] {
  const q = query.trim().toLowerCase();
  return [...included.map(i => ({ ...i, ticked: true })), ...candidates.map(i => ({ ...i, ticked: false }))]
    .filter(r => !q || r.name.toLowerCase().includes(q))
    .sort((x, y) => x.name.localeCompare(y.name));
}

// A locality an Area includes (#626), under its name: "3 nuclei · 41 not in a nucleus", from cluster-notebook's counts.
export function localityLine(l: IncludedLocality): string {
  return `${l.nucleusCount} ${l.nucleusCount === 1 ? 'nucleus' : 'nuclei'} · ${l.peopleNotInNucleus} not in a nucleus`;
}

export type LocalityPickerRow = LocalityCandidate & { ticked: boolean };

// The picker's Localities group (#626), as pickerRows: included ticked, the ones this user may add unticked, by name.
export function localityPickerRows(included: IncludedLocality[], candidates: LocalityCandidate[], query: string): LocalityPickerRow[] {
  const q = query.trim().toLowerCase();
  return [...included.map(l => ({ id: l.id, name: l.name, ticked: true })), ...candidates.map(l => ({ id: l.id, name: l.name, ticked: false }))]
    .filter(r => !q || r.name.toLowerCase().includes(q))
    .sort((x, y) => x.name.localeCompare(y.name));
}

// A county an Area includes whole (#631): "County C · 4 localities".
export function countyLine(c: AreaCounty): string {
  return `${c.name} · ${c.localityCount} ${c.localityCount === 1 ? 'locality' : 'localities'}`;
}

export type CountyPickerRow = AreaCounty & { ticked: boolean };

// The picker's Counties group (#631), as the others: included ticked, the ones this user may add unticked, by name.
export function countyPickerRows(included: AreaCounty[], candidates: AreaCounty[], query: string): CountyPickerRow[] {
  const q = query.trim().toLowerCase();
  return [...included.map(c => ({ ...c, ticked: true })), ...candidates.map(c => ({ ...c, ticked: false }))]
    .filter(r => !q || r.name.toLowerCase().includes(q))
    .sort((x, y) => x.name.localeCompare(y.name));
}

// What Save sends, from the ids included before and the ids ticked now (nuclei, localities and county names alike).
export function includeChanges(before: string[], ticked: Set<string>): { add: string[]; remove: string[] } {
  return { add: [...ticked].filter(id => !before.includes(id)), remove: before.filter(id => !ticked.has(id)) };
}

// Where Add person on an Area's page may put someone (#550; confirmed with cluster-notebook 2026-12-22): one of the
// Neighborhoods it includes (a person lives in a Neighborhood), else, on a locality Area, its locality (chosen at
// first); on a cluster Area, nowhere: they go at the cluster, kept out of SRP as today.
export function areaAddPlaces(included: Included[], typeOf: (name: string) => string | undefined, locality: { id: string; name: string } | null): {
  only: string[]; atLocalities: { id: string; name: string }[] | undefined; start: string | null; optional: boolean;
} {
  const only = included.filter(i => typeOf(i.name) === 'Neighborhood').map(i => i.name).sort((x, y) => x.localeCompare(y));
  return locality
    ? { only, atLocalities: [locality], start: localityValue(locality.id), optional: false }
    : { only, atLocalities: undefined, start: null, optional: true };
}
