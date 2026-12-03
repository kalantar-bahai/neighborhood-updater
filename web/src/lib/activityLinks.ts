// The Admin page's "Activities not linked to a nucleus" card (#257): its groups, and the nuclei "Link to nucleus" offers.
import type { AdminPlace } from './clusterNotebook';

// inSrp: SRP has this nucleus, so step 1 can't link to it (cluster-notebook refuses with NUCLEUS_IN_SRP); shown greyed.
export type NucleusChoice = { id: string; name: string; locality: string | null; inSrp: boolean };

// Every nucleus in the cluster, those in `locality` (directly or through a setting) first, each part by name.
export function nucleusChoices(places: AdminPlace[], locality: string | null): NucleusChoice[] {
  const byId = new Map(places.map(p => [p.id, p]));
  const localityOf = (p: AdminPlace): string | null => {
    for (let up = p.parentId ? byId.get(p.parentId) : undefined; up; up = up.parentId ? byId.get(up.parentId) : undefined) {
      if (up.type === 'locality') return up.name;
    }
    return null;
  };
  const choices = places.filter(p => p.type === 'nucleus').map(p => ({ id: p.id, name: p.name, locality: localityOf(p), inSrp: !!p.inSrp }));
  const here = (c: NucleusChoice) => (locality !== null && c.locality === locality ? 0 : 1);
  return choices.sort((a, b) => here(a) - here(b) || a.name.localeCompare(b.name));
}

// By locality, in the order cluster-notebook gives (by locality, running first); running and finished apart.
export function groupUnlinked<T extends { localityName: string | null; completed: boolean }>(list: T[]): { locality: string | null; running: T[]; finished: T[] }[] {
  const groups: { locality: string | null; running: T[]; finished: T[] }[] = [];
  for (const a of list) {
    let g = groups.find(x => x.locality === a.localityName);
    if (!g) { g = { locality: a.localityName, running: [], finished: [] }; groups.push(g); }
    (a.completed ? g.finished : g.running).push(a);
  }
  return groups;
}
