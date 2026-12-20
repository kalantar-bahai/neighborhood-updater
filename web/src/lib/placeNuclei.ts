import type { NucleusSummary } from '@/types';
import { childTree, type ChildNode } from './children';

// The nuclei in a place (#493), as its card lists them: those whose own place is there (the ids are cluster-notebook's
// answer), each inside its parent when the parent is there too. Confirmed with cluster-notebook 2026-12-19: whoever may
// open a place can read every nucleus in it, so none is missing from the user's own list.
export function placeNuclei(rows: NucleusSummary[], ids: string[]): ChildNode[] {
  const wanted = new Set(ids);
  const here = rows.filter(r => wanted.has(r.id)).sort((a, b) => a.nucleus.localeCompare(b.nucleus));
  const names = new Set(here.map(r => r.nucleus));
  const seen = new Set<string>();
  const nodes: ChildNode[] = [];
  const add = (row: NucleusSummary) => {
    const node = { row, children: childTree(here, row.nucleus) };
    const mark = (n: ChildNode) => { seen.add(n.row.nucleus); n.children.forEach(mark); };
    mark(node);
    nodes.push(node);
  };
  here.filter(r => !names.has(r.parentNucleus.trim())).forEach(add);
  // Nuclei that are each other's parents have no top of their own; the first by name stands in.
  for (const r of here) if (!seen.has(r.nucleus)) add(r);
  return nodes.sort((a, b) => a.row.nucleus.localeCompare(b.row.nucleus));
}
