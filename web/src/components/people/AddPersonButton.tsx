'use client';

import { useEffect, useState } from 'react';
import type { PersonDetails } from '@/lib/clusterNotebook';
import { individualDisplayName } from '@/lib/personName';
import { AddPerson, type Match } from './AddPerson';

// Q195 (owner: yes, 2026-12-12): one way to add someone who isn't found, wherever people are picked. Search first;
// when they aren't there, "Add “name”…" opens Add person with the typed name and the page's nucleus as the starting
// Neighborhood, and after Save the person goes straight into what was being done (onPicked). Offered only where the
// user may create a person in that cluster (createableEntityTypes has "individual"). Someone tapped under "Already
// here?" is picked the same way.
export type Picked = { id: string; name: string; inSrp: boolean; nucleus: string | null };

// Where adding is allowed: the cluster, asked once per nucleus or cluster and kept for the page's life (answers only).
const asked = new Map<string, Promise<string | null>>();
function addCluster(where: { nucleus?: string | null; cluster?: string | null }): Promise<string | null> {
  const q = where.cluster ? `cluster=${encodeURIComponent(where.cluster)}` : `nucleus=${encodeURIComponent(where.nucleus ?? '')}`;
  if (!asked.has(q)) {
    // Only a real answer is kept: a failed check is forgotten, so the next search asks again (review of #412).
    const answer = fetch(`/api/person-new?can=1&${q}`).then(async r => {
      if (!r.ok) throw new Error(String(r.status));
      return ((await r.json()) as { cluster: string | null }).cluster ?? null;
    });
    asked.set(q, answer.catch(() => { asked.delete(q); return null; }));
  }
  return asked.get(q)!;
}
export function useAddCluster(where: { nucleus?: string | null; cluster?: string | null }, enabled = true): string | null {
  const key = where.cluster ?? where.nucleus ?? '';
  const [found, setFound] = useState<{ key: string; cluster: string | null }>({ key: '', cluster: null });
  useEffect(() => {
    if (!enabled || !key) return;
    let live = true;
    void addCluster(where).then(c => { if (live) setFound({ key, cluster: c }); });
    return () => { live = false; };
    // where is read through key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return found.key === key ? found.cluster : null;
}

export const picked = {
  made: (d: PersonDetails): Picked => ({ id: d.individual.id, name: individualDisplayName(d.individual), inSrp: d.individual.inSrp, nucleus: d.homeNucleus?.name ?? null }),
  existing: (m: Match): Picked => ({ id: m.id, name: m.name, inSrp: m.inSrp, nucleus: m.nucleus ?? null }),
};

// The form alone, for a caller that opens it itself (Enter on a name nobody matches, Q195).
export function AddPersonDialog({ cluster, name, nucleus = null, require, onPicked, onClose }: {
  cluster: string; name: string; nucleus?: string | null; require?: 'srp'; onPicked: (p: Picked) => void; onClose: () => void;
}) {
  return (
    <AddPerson clusters={[cluster]} startName={name} startNucleus={nucleus} require={require} onClose={onClose}
      onMade={d => onPicked(picked.made(d))} onExisting={m => onPicked(picked.existing(m))} />
  );
}

// The button and its form. name: what was typed. nucleus: the page's (also the starting Neighborhood); cluster: when
// there's no nucleus (Admin). require 'srp': a class, group or study circle.
export function AddPersonButton({ name, nucleus = null, cluster = null, require, onPicked, style }: {
  name: string; nucleus?: string | null; cluster?: string | null; require?: 'srp'; onPicked: (p: Picked) => void; style?: React.CSSProperties;
}) {
  const allowed = useAddCluster({ nucleus, cluster });
  const [open, setOpen] = useState(false);
  if (!allowed || !name.trim()) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        style={{ textAlign: 'left', background: 'none', border: 'none', padding: '6px 2px', cursor: 'pointer', fontSize: 14, color: '#3182ce', minHeight: 44, ...style }}>
        Add “{name.trim()}”…
      </button>
      {open && <AddPersonDialog cluster={allowed} name={name} nucleus={nucleus} require={require} onClose={() => setOpen(false)} onPicked={onPicked} />}
    </>
  );
}
