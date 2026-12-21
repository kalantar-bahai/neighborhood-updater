'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import CollapsibleCard from '../CollapsibleCard';
import { drawableBoundaries, type NucleusBoundary, type TownOutline } from '@/lib/boundaries';
import type { OpenNucleus } from './BoundaryMap';
import type { SetOpen } from './shared';
import { apiFetch } from '@/lib/apiClient';

// MapLibre loads only when there is something to draw (#297): never on Home, nor on a page whose map stays closed.
const BoundaryMap = dynamic(() => import('./BoundaryMap'), { ssr: false, loading: () => <p className="map-note">Loading map…</p> });

// Map: the nucleus's boundaries (map step 5, owner 2026-12-04). Closed at first; the shapes are read the first time
// it opens, since they are large. The map moves with one finger in the card, with no list under it: the shapes speak for
// themselves (the owner's choice, Q99 B).
// A locality's or cluster's page uses it too (#497), with the shapes of its nuclei; there a tap on one names its nuclei,
// and the place's own outline is drawn too: a locality's town limits (#520), a cluster's border (#540).
// area: "Area: 0.42 sq mi" (lib/sourceNote areaText), read-only; not how it was measured (owner, 2026-12-13).
export default function MapCard({ name, url, mapOpen, setMapOpen, area, openNucleus }: {
  name: string;
  // Where its shapes are read from.
  url: string;
  mapOpen: boolean;
  setMapOpen: SetOpen;
  area?: string | null;
  openNucleus?: OpenNucleus;
}) {
  const [shapes, setShapes] = useState<{ boundaries: NucleusBoundary[]; outlines: TownOutline[] } | null>(null);
  const [loadError, setLoadError] = useState('');
  const started = useRef(false);
  // Memoized so the map isn't rebuilt on every render of the card.
  const drawable = useMemo(() => {
    if (!shapes) return null;
    const nuclei = drawableBoundaries(shapes.boundaries), towns = drawableBoundaries(shapes.outlines);
    return { boundaries: nuclei.shown, outlines: towns.shown, shown: nuclei.shown.length + towns.shown.length, skipped: nuclei.skipped + towns.skipped };
  }, [shapes]);

  async function load() {
    try {
      const res = await apiFetch(url);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load the boundaries.');
      setShapes({ boundaries: data.boundaries ?? [], outlines: data.outlines ?? [] });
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
        : drawable === null ? <p className="map-note">Loading…</p>
        : drawable.shown + drawable.skipped === 0 ? <p className="map-note">No boundary yet.</p>
        : drawable.shown === 0 ? <p className="map-note">{"The boundaries couldn't be drawn."}</p>
        : (
          <>
            <BoundaryMap boundaries={drawable.boundaries} outlines={drawable.outlines} label={`Map of ${name}`} openNucleus={openNucleus} />
            {drawable.skipped > 0 && <p className="map-note" style={{ marginTop: 6 }}>{drawable.skipped === 1 ? "1 boundary couldn't be drawn." : `${drawable.skipped} boundaries couldn't be drawn.`}</p>}
            {area && <div className="map-area">{area}</div>}
          </>
        )}
    </CollapsibleCard>
  );
}
