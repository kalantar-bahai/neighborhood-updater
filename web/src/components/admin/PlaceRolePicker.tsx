'use client';

import { useEffect, useRef, useState } from 'react';
import type { AdminPlace, RoleGrant } from '@/lib/clusterNotebook';
import { adminRead } from '@/lib/apiClient';
import PlaceTree from './PlaceTree';
import { INPUT, SMALL_BTN } from './styles';
import { roleLabel } from '@kalantar-bahai/activity-ui';

export type PlaceRole = { entityId: string; role: string };

// Pick a place in the cluster, then a role offered at that place. onChange gets {entityId, role} whenever both are
// chosen, null whenever the choice is incomplete, and 'none' for an explicit "No new role" (only with `optional`, which
// starts with "No new role" ticked, so the parent's initial value should be 'none'). Mount it to start; it loads the
// places itself, and unmounting discards it, including any reply still in flight.
export default function PlaceRolePicker({ cluster, onChange, optional = false }: {
  cluster: string; onChange: (v: PlaceRole | 'none' | null) => void; optional?: boolean;
}) {
  const [places, setPlaces] = useState<AdminPlace[] | null>(null);
  const [filter, setFilter] = useState('');
  const [place, setPlace] = useState<AdminPlace | null>(null);
  const [grants, setGrants] = useState<RoleGrant[] | null>(null);
  const [role, setRole] = useState('');
  const [noRole, setNoRole] = useState(optional);
  const [error, setError] = useState('');
  // Place now chosen; a roles reply for any other place is dropped.
  const placeId = useRef<string | null>(null);

  useEffect(() => {
    let live = true;
    void adminRead(`/api/admin/places?cluster=${encodeURIComponent(cluster)}`, "Couldn't load places").then(({ data, error }) => {
      if (!live) return;
      if (error) { setError(error); return; }
      setPlaces(data.places);
    });
    return () => { live = false; placeId.current = null; };
  }, [cluster]);

  const resetPlace = () => { placeId.current = null; setPlace(null); setGrants(null); setRole(''); };
  const clearPlace = () => { resetPlace(); onChange(null); };

  const choosePlace = async (p: AdminPlace) => {
    setError('');
    placeId.current = p.id; setPlace(p); setGrants(null); setRole('');
    onChange(null);
    const { data, error } = await adminRead(`/api/admin/places?entityId=${encodeURIComponent(p.id)}`, "Couldn't load the roles for this place");
    if (placeId.current !== p.id) return;
    if (error) { setError(error); clearPlace(); return; }
    const g: RoleGrant[] = data.roles;
    const first = g[0]?.role ?? '';
    setGrants(g); setRole(first);
    onChange(first ? { entityId: p.id, role: first } : null);
  };

  const chooseRole = (v: string) => { setRole(v); onChange(place && v ? { entityId: place.id, role: v } : null); };

  const toggleNoRole = (checked: boolean) => {
    setNoRole(checked);
    if (checked) { resetPlace(); setFilter(''); }
    onChange(checked ? 'none' : null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {optional && (
        <label style={{ fontSize: 14 }}>
          <input type="checkbox" checked={noRole} onChange={e => toggleNoRole(e.target.checked)} /> No new role
        </label>
      )}
      {!noRole && (!place ? (
        <PlaceTree places={places} failed={!!error} filter={filter} onFilter={setFilter} onPick={choosePlace} />
      ) : (
        <>
          <div style={{ fontSize: 13 }}>
            Place: <strong>{place.name}</strong>{' '}
            <button type="button" onClick={clearPlace} style={SMALL_BTN}>Change</button>
          </div>
          {grants === null ? <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>
            : grants.length === 0 ? <div style={{ fontSize: 13, color: '#718096' }}>No roles can be given here.</div>
            : (
              <select value={role} onChange={e => chooseRole(e.target.value)} aria-label="Role" style={{ ...INPUT, width: 'auto' }}>
                {grants.map(g => <option key={g.role} value={g.role}>{roleLabel(g.role).label}</option>)}
              </select>
            )}
        </>
      ))}
      {error && <div style={{ color: '#c53030', fontSize: 13 }}>{error}</div>}
    </div>
  );
}
