import type { NucleusSummary } from '@/types';

// One child nucleus on the Children card, with its own children nested under it.
export type ChildNode = { row: NucleusSummary; children: ChildNode[] };

// The nuclei under `name`, any depth deep, each level sorted by name. Built from the nucleus list the user can
// see (there is no server-side child list; confirmed with cluster-notebook 2026-11-27), so a child they can't
// read isn't there. cluster-notebook didn't always refuse cycles (A under B under A, a nucleus as its own
// parent), so `visited` keeps every nucleus to one appearance and ends the walk.
export function childTree(rows: NucleusSummary[], name: string): ChildNode[] {
  const byParent = new Map<string, NucleusSummary[]>();
  for (const r of rows) {
    const p = (r.parentNucleus || '').trim();
    if (!p) continue;
    const list = byParent.get(p);
    if (list) list.push(r); else byParent.set(p, [r]);
  }
  const visited = new Set([name]);
  const walk = (parent: string): ChildNode[] =>
    (byParent.get(parent) ?? [])
      .filter(r => !visited.has(r.nucleus))
      .sort((a, b) => a.nucleus.localeCompare(b.nucleus))
      .map(r => { visited.add(r.nucleus); return r; })
      .map(r => ({ row: r, children: walk(r.nucleus) }));
  return walk(name);
}

// Where Home lists a nucleus at the top level, besides inside its parent (owner, 2026-12-02, #246: a neighbourhood
// "sort of has 2 parents. A geographic locality parent and a non-geographic (area) parent. I want it to appear in
// both"). A locality: at the top of it, when the nucleus has a locality and no parent, or a parent with no locality
// (an Area). null: at the top of the cluster, when it has neither a locality nor a parent. undefined: only inside its
// parent, wherever that is listed. A parent the user can't see counts as none. Q202: an Area at a locality holds its
// children in that locality only inside it; one in another locality is also at the top of its own, as under an Area
// at the cluster.
export function homeTop(rows: NucleusSummary[], r: NucleusSummary): string | null | undefined {
  const parentName = (r.parentNucleus || '').trim();
  const parent = parentName && parentName !== r.nucleus ? rows.find(x => x.nucleus === parentName) : undefined;
  const locality = (r.locality || '').trim();
  const parentLocality = (parent?.locality || '').trim();
  if (parent && parentLocality && (parent.nucleusType !== 'Area' || parentLocality === locality)) return undefined;
  if (locality) return locality;
  return parent ? undefined : null;
}
