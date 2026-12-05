'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import CollapsibleCard from '../CollapsibleCard';
import { boundaryList, drawableBoundaries, type NucleusBoundary } from '@/lib/boundaries';
import { BOUNDARY_COLORS } from '@/lib/mapConfig';
import type { SetOpen } from './shared';

// MapLibre loads only when there is something to draw (#297): never on Home, nor on a page whose map stays closed.
const BoundaryMap = dynamic(() => import('./BoundaryMap'), { ssr: false, loading: () => <p className="map-note">Loading map…</p> });

// Map: the nucleus's boundaries (map step 5, owner 2026-12-04). Closed at first; the shapes are read the first time
// it opens, since they are large.
export default function MapCard({ nucleus, mapOpen, setMapOpen }: { nucleus: string; mapOpen: boolean; setMapOpen: SetOpen }) {
  const [boundaries, setBoundaries] = useState<NucleusBoundary[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const started = useRef(false);
  // Memoized so the map isn't rebuilt on every render of the card.
  const drawable = useMemo(() => (boundaries ? drawableBoundaries(boundaries) : null), [boundaries]);

  async function load() {
    try {
      const res = await fetch(`/api/nucleus/boundaries?name=${encodeURIComponent(nucleus)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load the boundaries.');
      setBoundaries(data.boundaries ?? []);
      setLoadError('');
    } catch (e: unknown) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }

  // Fetch the first time the card is open (it may start open, from a remembered state).
  useEffect(() => {
    if (!mapOpen || started.current) return;
    started.current = true;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per mount, when first open
  }, [mapOpen]);

  return (
    <CollapsibleCard title="Map" open={mapOpen} onToggle={() => setMapOpen(o => !o)}>
      {loadError ? <p className="map-note" style={{ color: '#c53030' }}>{loadError}</p>
        : boundaries === null ? <p className="map-note">Loading…</p>
        : boundaries.length === 0 ? <p className="map-note">No boundary yet.</p>
        : drawable!.shown.length === 0 ? <p className="map-note">{"This nucleus's boundaries couldn't be drawn."}</p>
        : (
          <>
            <BoundaryMap boundaries={drawable!.shown} />
            {drawable!.skipped > 0 && <p className="map-note" style={{ marginTop: 6 }}>{drawable!.skipped === 1 ? "1 boundary couldn't be drawn." : `${drawable!.skipped} boundaries couldn't be drawn.`}</p>}
            <ul className="map-list">
              {boundaryList(drawable!.shown).map((b, i) => (
                <li key={i}>
                  <span className="map-swatch" style={{ borderColor: b.drawn ? BOUNDARY_COLORS.drawn : BOUNDARY_COLORS.area, borderStyle: b.drawn ? 'solid' : 'dashed' }} />
                  {b.name} <span className="map-what">· {b.what}</span>
                </li>
              ))}
            </ul>
          </>
        )}
    </CollapsibleCard>
  );
}
