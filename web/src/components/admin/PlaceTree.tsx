import type { AdminPlace } from '@/lib/clusterNotebook';
import { placeTree } from '@/lib/admin';
import { INPUT } from './styles';

// A filter box over the cluster's places, shown as an indented tree. `places` is null until loaded; `failed` hides
// "Loading…" when they won't arrive.
export default function PlaceTree({ places, failed, filter, onFilter, onPick }: {
  places: AdminPlace[] | null; failed?: boolean; filter: string; onFilter: (v: string) => void; onPick: (p: AdminPlace) => void;
}) {
  return (
    <>
      <input type="text" value={filter} onChange={e => onFilter(e.target.value)}
        placeholder="Filter places…" aria-label="Filter places" style={INPUT} />
      {places === null ? (failed ? null : <div style={{ fontSize: 12, color: '#718096' }}>Loading…</div>) : (
        <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {placeTree(places, filter).map(({ place, depth }) => (
            <button key={place.id} type="button" onClick={() => onPick(place)}
              style={{ textAlign: 'left', background: 'none', border: 'none', padding: `4px 4px 4px ${4 + depth * 12}px`, fontSize: 14, cursor: 'pointer' }}>
              {place.name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
