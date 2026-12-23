import type { Included } from './clusterNotebook';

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

// What Save sends, from the ids included before and the ids ticked now.
export function includeChanges(before: string[], ticked: Set<string>): { add: string[]; remove: string[] } {
  return { add: [...ticked].filter(id => !before.includes(id)), remove: before.filter(id => !ticked.has(id)) };
}
