'use client';

import { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { boundaryBounds, boundaryFeatures, type NucleusBoundary } from '@/lib/boundaries';
import { BOUNDARY_COLORS, MAP_STYLE_URL } from '@/lib/mapConfig';

// The map itself (#297). Loaded only through MapCard's dynamic import, so MapLibre's code never reaches a page that
// doesn't open the map. Boundaries only: no people, addresses or pins.
export default function BoundaryMap({ boundaries }: { boundaries: NucleusBoundary[] }) {
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bounds = boundaryBounds(boundaries);
    if (!el.current || !bounds) return;
    const map = new maplibregl.Map({
      container: el.current,
      style: MAP_STYLE_URL,
      bounds,
      // Room for the zoom buttons (right) and the credit (bottom), so no edge of a shape sits under them.
      fitBoundsOptions: { padding: { top: 24, left: 24, right: 52, bottom: 64 } },
      attributionControl: { compact: true },
      cooperativeGestures: true,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.on('load', () => {
      map.addSource('boundaries', { type: 'geojson', data: boundaryFeatures(boundaries) });
      const color = ['case', ['get', 'drawn'], BOUNDARY_COLORS.drawn, BOUNDARY_COLORS.area] as maplibregl.ExpressionSpecification;
      map.addLayer({ id: 'boundary-fill', type: 'fill', source: 'boundaries', paint: { 'fill-color': color, 'fill-opacity': 0.12 } });
      map.addLayer({ id: 'boundary-area-line', type: 'line', source: 'boundaries', filter: ['!', ['get', 'drawn']],
        paint: { 'line-color': BOUNDARY_COLORS.area, 'line-width': 2, 'line-dasharray': [2, 2] } });
      map.addLayer({ id: 'boundary-drawn-line', type: 'line', source: 'boundaries', filter: ['get', 'drawn'],
        paint: { 'line-color': BOUNDARY_COLORS.drawn, 'line-width': 3 } });
    });
    return () => map.remove();
  }, [boundaries]);

  return <div ref={el} style={{ height: 300, borderRadius: 6, overflow: 'hidden' }} />;
}
