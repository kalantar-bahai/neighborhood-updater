'use client';

import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { boundaryBounds, boundaryFeatures, type NucleusBoundary } from '@/lib/boundaries';
import { BOUNDARY_COLORS, CREDIT_SHOW_MS, FALLBACK_STYLE, MAP_NOTES, MAP_STYLE_URL, STYLE_TIMEOUT_MS } from '@/lib/mapConfig';
import { collapseCredit } from '@/lib/mapCredit';

// The map itself (#297). Loaded only through MapCard's dynamic import, so MapLibre's code never reaches a page that
// doesn't open the map. Boundaries only: no people, addresses or pins.
// The boundaries are drawn whatever happens to the style (#299): if it fails or doesn't arrive in time, they go on a
// plain background with a note; a browser without WebGL gets a note instead of a broken page.
// It moves with one finger in the card, with zoom buttons (the owner's choice, Q99 B). label names it for screen
// readers only ("Map of <nucleus>"); nothing under the map names the shapes.
export default function BoundaryMap({ boundaries, label }: { boundaries: NucleusBoundary[]; label: string }) {
  const el = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState<string | null>(null);
  // Checked once, up front: MapLibre can't start without WebGL.
  const [webGl] = useState(hasWebGl);

  useEffect(() => {
    const bounds = boundaryBounds(boundaries);
    if (!el.current || !bounds || !webGl) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: el.current,
        style: MAP_STYLE_URL,
        bounds,
        // Room for the zoom buttons (right) and the credit (bottom), so no edge of a shape sits under them.
        fitBoundsOptions: { padding: { top: 24, left: 24, right: 52, bottom: 64 } },
        attributionControl: { compact: true },
      });
    } catch (e: unknown) {
      // WebGL that passed the check but still fails to start: leave the box empty rather than break the page.
      console.error('map failed to start:', e instanceof Error ? e.message : e);
      return;
    }
    // MapLibre's canvas is the map's region ("Map"); name it for the nucleus.
    map.getCanvas().setAttribute('aria-label', label);
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    // The credit shows first, then folds to its (i) after five seconds or as soon as the map moves (#303).
    const foldCredit = () => { collapseCredit(el.current?.querySelector('.maplibregl-ctrl-attrib') ?? null); };
    let creditTimer: ReturnType<typeof setTimeout> | undefined;
    map.once('load', () => { creditTimer = setTimeout(foldCredit, CREDIT_SHOW_MS); });
    map.on('movestart', foldCredit);

    const drawBoundaries = () => {
      if (map.getSource('boundaries')) return;
      map.addSource('boundaries', { type: 'geojson', data: boundaryFeatures(boundaries) });
      const color = ['case', ['get', 'drawn'], BOUNDARY_COLORS.drawn, BOUNDARY_COLORS.area] as maplibregl.ExpressionSpecification;
      map.addLayer({ id: 'boundary-fill', type: 'fill', source: 'boundaries', paint: { 'fill-color': color, 'fill-opacity': 0.12 } });
      map.addLayer({ id: 'boundary-area-line', type: 'line', source: 'boundaries', filter: ['!', ['get', 'drawn']],
        paint: { 'line-color': BOUNDARY_COLORS.area, 'line-width': 2, 'line-dasharray': [2, 2] } });
      map.addLayer({ id: 'boundary-drawn-line', type: 'line', source: 'boundaries', filter: ['get', 'drawn'],
        paint: { 'line-color': BOUNDARY_COLORS.drawn, 'line-width': 3 } });
    };
    // style.load fires for the real style and again for the fallback, so the boundaries are drawn on either.
    map.on('style.load', drawBoundaries);

    let styled = false;
    let fellBack = false;
    map.once('style.load', () => { styled = true; });
    const fallBack = () => {
      if (styled || fellBack) return;
      fellBack = true;
      setNote(MAP_NOTES.noBackground);
      map.setStyle(FALLBACK_STYLE);
    };
    // A style that fails to load reports an error before style.load; tile errors after it are left alone.
    map.on('error', fallBack);
    const timer = setTimeout(fallBack, STYLE_TIMEOUT_MS);

    return () => { clearTimeout(timer); clearTimeout(creditTimer); map.remove(); };
  }, [boundaries, webGl, label]);

  if (!webGl) return <p className="map-note">{MAP_NOTES.noWebGl}</p>;
  return (
    <>
      <div ref={el} style={{ height: 300, borderRadius: 6, overflow: 'hidden' }} />
      {note && <p className="map-note" style={{ marginTop: 6 }}>{note}</p>}
    </>
  );
}

function hasWebGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
