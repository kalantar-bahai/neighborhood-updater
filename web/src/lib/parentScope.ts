import type { EstimateFigures, NucleusGroup, PermissionSet } from './clusterNotebook';

// A parent nucleus page shows itself plus its child neighbourhoods ("including", the default) or itself only
// (design approved by the owner 2026-11-30, issue #189). Browser-safe: no server imports.

export type Scope = 'including' | 'only';
// What the page shows in "including": the summed activities and circle figures, each with a row per nucleus.
export type GroupTotals = { activities: NonNullable<NucleusGroup['activities']>; estimates: NonNullable<NucleusGroup['estimates']> };
const KEY = 'nucleusScope';

export const NO_ACCESS: PermissionSet = {
  canRead: false, canWrite: false, canChangeIdentity: false, canDelete: false,
  canAssignRoles: false, assignableRoles: [], createableEntityTypes: [],
};

// The key the page's permissions map uses for a nucleus name.
export function normName(s: string): string { return (s || '').toLowerCase().trim(); }

// This device's store, or null where the browser refuses it (private windows, blocked site data).
export function deviceStore(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}

// The switch, remembered per device; "including" unless "only" was chosen. A blocked store means the default.
export function readScope(store: Pick<Storage, 'getItem'> | null): Scope {
  try {
    return store?.getItem(KEY) === 'only' ? 'only' : 'including';
  } catch {
    return 'including';
  }
}

export function writeScope(store: Pick<Storage, 'setItem'> | null, s: Scope): void {
  try { store?.setItem(KEY, s); } catch { /* not remembered; the default applies next time */ }
}

const neighbourhoods = (n: number) => `${n} child neighbourhood${n === 1 ? '' : 's'}`;

// The switch's "including" option, or null (no switch) when there are no child neighbourhoods.
export function scopeSwitchLabel(count: number): string | null {
  return count > 0 ? `Including ${neighbourhoods(count)}` : null;
}

// area (#550): an Area's totals are over what it includes, and never count up to its locality or cluster.
export function totalsCaption(count: number, area = false): string {
  // count is the server's childCount: what it includes and the neighbourhoods under them.
  if (area) return `Totals for ${count} neighbourhood${count === 1 ? '' : 's'} · not added to the locality or cluster`;
  return `Totals for this and ${neighbourhoods(count)} · read only`;
}

// Whether a page shows its group (#189): on the switch's "including" side, when it has child neighbourhoods. An Area's
// page (#550) is always over what it includes: it has no switch, and holds nothing of its own.
export function isIncluding(nucleusType: string, scope: Scope, childTotal: number): boolean {
  return childTotal > 0 && (nucleusType === 'Area' || scope === 'including');
}

// After the name of an item that belongs to a child: " · Maple Annex". Nothing for the page's own items.
export function childTag(page: string, rowNucleus: string): string {
  return rowNucleus === page ? '' : ` · ${rowNucleus}`;
}

// Edits act on the nucleus an item belongs to, with that nucleus's permissions.
export function itemPermissions(rowNucleus: string, all: Record<string, PermissionSet>): PermissionSet {
  return all[normName(rowNucleus)] ?? NO_ACCESS;
}

// The ⓘ breakdown under the totals: one row per nucleus in the server's order (this one first), then a row per
// locality an Area includes whole (#632), then the total. A nucleus whose population its whole locality stands in for
// is muted in that cell: shown, but not in the total. Null (not recorded) stays null; the table shows it empty, never 0.
export function breakdownRows<F extends Record<string, number | null>>(
  byNucleus: { nucleus: { name: string }; figures: F; populationCounted?: boolean }[], totals: F, keys: (keyof F)[],
  localities: { name: string; population: number | null }[] = [],
): { name: string; cells: (number | null)[]; total: boolean; muted: boolean[] }[] {
  const none = keys.map(() => false);
  return [
    ...byNucleus.map(r => ({
      name: r.nucleus.name, cells: keys.map(k => r.figures[k]), total: false,
      muted: keys.map(k => k === 'population' && r.populationCounted === false),
    })),
    ...localities.map(l => ({ name: l.name, cells: keys.map(k => (k === 'population' ? l.population : null)), total: false, muted: none })),
    { name: 'Total', cells: keys.map(k => totals[k]), total: true, muted: none },
  ];
}

// One of the circle's estimates over the group, as the form shows it ('' when no nucleus has it). The form's
// totalPop is the group's population; the other keys share their names.
export function groupEstimate(key: EstimateFormKey, totals: EstimateFigures): string {
  const v = totals[key === 'totalPop' ? 'population' : key];
  return v === null ? '' : String(v);
}
type EstimateFormKey = 'totalPop' | Exclude<keyof EstimateFigures, 'population' | 'households' | 'connectedPopulation' | 'connectedHouseholds'>;

// The child count the Home list suggests, so a parent page opens in "including" without first loading its own lists:
// Neighborhood descendants of a Neighborhood, walking through Neighborhoods only (the server's rule, which then gives
// the real count). An Area includes nuclei instead (#550), which Home's rows don't show: the server counts them.
export function likelyChildCount(rows: { nucleus: string; parentNucleus: string; nucleusType: string }[], name: string): number {
  const isHood = (r: { nucleusType: string }) => r.nucleusType === 'Neighborhood';
  const self = rows.find(r => r.nucleus === name);
  if (!self || !isHood(self)) return 0;
  let count = 0;
  const walk = (parent: string) => {
    for (const r of rows) if (r.parentNucleus === parent && isHood(r)) { count++; walk(r.nucleus); }
  };
  walk(name);
  return count;
}

// What a figure of the circle or the Overview shows (#193): the group's total in "including" (blank while it loads,
// never this nucleus's own, which would read as the total), this nucleus's own otherwise.
export function shownFigure(key: Parameters<typeof groupEstimate>[0], including: boolean, totals: EstimateFigures | null, own: string): string {
  if (!including) return own;
  return totals ? groupEstimate(key, totals) : '';
}
