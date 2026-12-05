// The map credit on a phone (#303, Q98 b). MapLibre's compact credit starts open and only folds to its (i) when the
// map is dragged. OpenStreetMap's attribution guidelines allow folding it "automatically on map interaction" or
// "automatically after five seconds", as long as it was shown first and the (i) stays to open it again (checked
// 2026-12-05). This folds it the same way MapLibre does on a drag.
type CreditEl = { classList: { contains(c: string): boolean; remove(c: string): void } };

export function collapseCredit(el: CreditEl | null): boolean {
  if (!el || !el.classList.contains('maplibregl-compact') || !el.classList.contains('maplibregl-compact-show')) return false;
  el.classList.remove('maplibregl-compact-show');
  return true;
}
