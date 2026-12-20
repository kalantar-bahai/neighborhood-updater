import { useEffect, useState } from 'react';
import { apiFetch, readJson, sendJson } from '@/lib/apiClient';
import { ASSIGNED_HERE, type AssignedHere, type PlaceData, type PlaceRole } from '@/lib/place';
import type { Worker } from '@/types';
import WorkerListModal from '../WorkerListModal';

const TITLES: Record<AssignedHere, string> = { abm: 'ABM', 'abm-assistant': 'ABM Assistant' };

// Giving and ending the ABM and ABM Assistant of a place (#496), with the nucleus page's own popup. `can` holds the roles
// the user may give; their labels open the popup. Nothing is offered until the answer is in, or when it fails.
export function usePlaceRoles(place: PlaceData, onSaved: (change: Partial<PlaceData>) => void) {
  const [can, setCan] = useState<PlaceRole[]>([]);
  const [shown, setShown] = useState<AssignedHere | null>(null);
  useEffect(() => {
    let live = true;
    apiFetch(`/api/place/roles?id=${encodeURIComponent(place.id)}&cluster=${encodeURIComponent(place.cluster.id)}`)
      .then(r => readJson(r, "Couldn't read the roles."))
      .then(d => { if (live) setCan(d.roles); }, () => {});
    return () => { live = false; };
  }, [place.id, place.cluster.id]);

  const role = ASSIGNED_HERE.find(r => r.role === shown);
  const at = role?.atCluster ? place.cluster : place;
  const held = (p: PlaceData) => (p.holders ?? []).filter(h => h.role === shown && h.at === at.id);
  const people = (p: PlaceData): Worker[] => held(p).map(({ id, name, inSrp }) => ({ id, name, email: '', inSrp }));

  // The popup saves after every step, so the new list has one person more or one fewer.
  async function save(ids: string[], before: Worker[]): Promise<Worker[]> {
    const added = ids.find(id => !before.some(w => w.id === id));
    const gone = held(place).find(h => !ids.includes(h.id));
    if (!added && !gone) return before;
    const res = added
      ? await sendJson('/api/place/roles', 'POST', { id: place.id, at: at.id, role: shown, individualId: added })
      : await sendJson('/api/place/roles', 'DELETE', { id: place.id, roleId: gone!.roleId });
    const { place: now } = await readJson(res, "Couldn't save that change.") as { place: PlaceData | null };
    // Null: the user ended the role that let them open this place.
    if (!now) { window.location.assign('/'); return before; }
    onSaved({ roles: now.roles, holders: now.holders });
    return people(now);
  }

  return {
    can, open: setShown,
    // Anyone in the cluster can be chosen: an ABM or assistant often lives elsewhere in it.
    popup: shown && (
      <WorkerListModal title={TITLES[shown]} role={shown} where={at.name} at={{ place: place.cluster.id, name: place.cluster.name, cluster: place.cluster.name }}
        workers={people(place)} save={save} onChange={() => {}} onClose={() => setShown(null)} />
    ),
  };
}
