'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import CollapsibleCard from '../CollapsibleCard';
import { boundaryList, drawableBoundaries, type NucleusBoundary } from '@/lib/boundaries';
import { BOUNDARY_COLORS } from '@/lib/mapConfig';
import { readMapMode, writeMapMode, type MapMode } from '@/lib/mapMode';
import type { SetOpen } from './shared';
import { SourceNoteLine } from './fields';
import type { SourceNote } from '@/lib/sourceNote';

// MapLibre loads only when there is something to draw (#297): never on Home, nor on a page whose map stays closed.
const BoundaryMap = dynamic(() => import('./BoundaryMap'), { ssr: false, loading: () => <p className="map-note">Loading map…</p> });

// Marks the history entry pushed while the full-screen map is open, so the phone's Back closes it (#303).
const FULL_MAP = 'nucleusAssistantFullMap';

function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

// Map: the nucleus's boundaries (map step 5, owner 2026-12-04). Closed at first; the shapes are read the first time
// it opens, since they are large. The card shows a still map; tapping it opens a full-screen map that moves with
// normal controls (#303, Q98 A).
// area: "Area: 0.42 sq mi" (lib/sourceNote areaText), read-only, with where it came from (cluster-notebook #286).
export default function MapCard({ nucleus, mapOpen, setMapOpen, isAdmin, area, areaNote }: { nucleus: string; mapOpen: boolean; setMapOpen: SetOpen; isAdmin: boolean; area: string | null; areaNote: SourceNote | null }) {
  const [boundaries, setBoundaries] = useState<NucleusBoundary[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [full, setFull] = useState(false);
  // TEMPORARY (#303, Q98): A or B while the owner compares them; Administrators see the switch. Remove with
  // lib/mapMode.ts once the owner chooses.
  const [mode, setMode] = useState<MapMode>(() => readMapMode(storage()));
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

  // While the full-screen map is open: the phone's Back (or Escape) closes it, and the page behind doesn't scroll.
  useEffect(() => {
    if (!full) return;
    const onPop = () => setFull(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeFull(); };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [full]);

  function openFull() {
    window.history.pushState({ ...window.history.state, [FULL_MAP]: true }, '', window.location.href);
    setFull(true);
  }
  function closeFull() {
    if (window.history.state?.[FULL_MAP]) window.history.back();
    else setFull(false);
  }
  function switchMode() {
    const next: MapMode = mode === 'tap' ? 'drag' : 'tap';
    writeMapMode(storage(), next);
    setMode(next);
  }

  return (
    <CollapsibleCard title="Map" open={mapOpen} onToggle={() => setMapOpen(o => !o)}>
      {loadError ? <p className="map-note" style={{ color: '#c53030' }}>{loadError}</p>
        : boundaries === null ? <p className="map-note">Loading…</p>
        : boundaries.length === 0 ? <p className="map-note">No boundary yet.</p>
        : drawable!.shown.length === 0 ? <p className="map-note">{"This nucleus's boundaries couldn't be drawn."}</p>
        : (
          <>
            {mode === 'drag' ? <BoundaryMap boundaries={drawable!.shown} view="move" />
              : (
                <div className="map-still" role="button" tabIndex={0} aria-label="Open the map full screen"
                  onClick={e => { if (!(e.target as HTMLElement).closest('.maplibregl-ctrl')) openFull(); }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFull(); } }}>
                  <BoundaryMap boundaries={drawable!.shown} view="still" />
                  <span className="map-open-hint" aria-hidden>⤢ Open map</span>
                </div>
              )}
            {drawable!.skipped > 0 && <p className="map-note" style={{ marginTop: 6 }}>{drawable!.skipped === 1 ? "1 boundary couldn't be drawn." : `${drawable!.skipped} boundaries couldn't be drawn.`}</p>}
            <ul className="map-list">
              {boundaryList(drawable!.shown).map((b, i) => (
                <li key={i}>
                  <span className="map-swatch" style={{ borderColor: b.drawn ? BOUNDARY_COLORS.drawn : BOUNDARY_COLORS.area, borderStyle: b.drawn ? 'solid' : 'dashed' }} />
                  {b.name} <span className="map-what">· {b.what}</span>
                </li>
              ))}
            </ul>
            {area && <div className="map-area">{area}<SourceNoteLine note={areaNote} /></div>}
            {isAdmin && (
              <p className="map-note map-test">
                Test (temporary): {mode === 'tap' ? 'A, tap opens a full-screen map.' : 'B, the map moves in the card.'}{' '}
                <button type="button" className="map-test-switch" onClick={switchMode}>Try {mode === 'tap' ? 'B' : 'A'}</button>
              </p>
            )}
            {full && createPortal(
              <div className="map-full" role="dialog" aria-modal="true" aria-label={`Map of ${nucleus}`}>
                <div className="map-full-bar">
                  <button type="button" className="map-full-back" onClick={closeFull}>← Back</button>
                  <span className="map-full-title">{nucleus}</span>
                </div>
                <BoundaryMap boundaries={drawable!.shown} view="full" />
              </div>,
              document.body,
            )}
          </>
        )}
    </CollapsibleCard>
  );
}
