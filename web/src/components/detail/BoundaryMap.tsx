'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { boundaryBounds, boundaryFeatures, nucleiAt, outlineFeatures, type NucleusBoundary, type TownOutline } from '@/lib/boundaries';
import { BOUNDARY_COLORS, CREDIT_SHOW_MS, FALLBACK_STYLE, MAP_NOTES, MAP_STYLE_URL, STYLE_TIMEOUT_MS, TOWN_COLOR } from '@/lib/mapConfig';
import { collapseCredit } from '@/lib/mapCredit';

// The map itself (#297). Loaded only through MapCard's dynamic import, so MapLibre's code never reaches a page that
// doesn't open the map. Boundaries only: no people, addresses or pins.
// The boundaries are drawn whatever happens to the style (#299): if it fails or doesn't arrive in time, they go on a
// plain background with a note; a browser without WebGL gets a note instead of a broken page.
// It moves with one finger in the card, with zoom buttons (the owner's choice, Q99 B). label names it for screen
// readers only ("Map of <nucleus>"); nothing under the map names the shapes.
// openNucleus is for a place's map (#497), where the shapes are many nuclei's: a tap names the ones there, and opens one
// the person may open. The same nuclei are listed on the page, for those who can't tap a shape.
export type OpenNucleus = { can: (id: string) => boolean; open: (name: string) => void };

export default function BoundaryMap({ boundaries, outlines, label, openNucleus }: { boundaries: NucleusBoundary[]; outlines: TownOutline[]; label: string; openNucleus?: OpenNucleus }) {
  const el = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState<string | null>(null);
  // Checked once, up front: MapLibre can't start without WebGL.
  const [webGl] = useState(hasWebGl);

  // An effect event, so a new openNucleus on each render doesn't build the map again.
  const tapped = useEffectEvent((map: maplibregl.Map, at: maplibregl.MapMouseEvent) => {
    if (!openNucleus || !map.getLayer('boundary-fill')) return;
    const shapes = map.queryRenderedFeatures(at.point, { layers: ['boundary-fill'] }).map(f => Number(f.properties.shape));
    const nuclei = nucleiAt(boundaries, shapes);
    if (nuclei.length === 0) return;
    const names = document.createElement('div');
    names.className = 'map-names';
    for (const n of nuclei) {
      const can = openNucleus.can(n.id);
      const line = document.createElement(can ? 'button' : 'div');
      line.textContent = n.name;
      if (can) line.addEventListener('click', () => openNucleus.open(n.name));
      names.append(line);
    }
    new maplibregl.Popup({ maxWidth: '240px', padding: { top: 8, left: 8, right: 52, bottom: 8 } }).setLngLat(at.lngLat).setDOMContent(names).addTo(map);
  });

  useEffect(() => {
    const bounds = boundaryBounds([...boundaries, ...outlines]);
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
      // The towns first, so a nucleus's line shows on top where the two run together. Not tapped: only the fills are.
      map.addSource('towns', { type: 'geojson', data: outlineFeatures(outlines) });
      map.addLayer({ id: 'town-line', type: 'line', source: 'towns', layout: { 'line-join': 'round' }, paint: { 'line-color': TOWN_COLOR, 'line-width': townWidth(outlines.length) } });
      const color = ['case', ['get', 'drawn'], BOUNDARY_COLORS.drawn, BOUNDARY_COLORS.area] as maplibregl.ExpressionSpecification;
      map.addLayer({ id: 'boundary-fill', type: 'fill', source: 'boundaries', paint: { 'fill-color': color, 'fill-opacity': 0.12 } });
      map.addLayer({ id: 'boundary-area-line', type: 'line', source: 'boundaries', filter: ['!', ['get', 'drawn']],
        paint: { 'line-color': BOUNDARY_COLORS.area, 'line-width': lineWidth(2), 'line-dasharray': [2, 2] } });
      map.addLayer({ id: 'boundary-drawn-line', type: 'line', source: 'boundaries', filter: ['get', 'drawn'],
        paint: { 'line-color': BOUNDARY_COLORS.drawn, 'line-width': lineWidth(3) } });
    };
    // style.load fires for the real style and again for the fallback, so the boundaries are drawn on either.
    map.on('style.load', drawBoundaries);

    map.on('click', e => tapped(map, e));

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
  }, [boundaries, outlines, webGl, label]);

  if (!webGl) return <p className="map-note">{MAP_NOTES.noWebGl}</p>;
  return (
    <>
      <div ref={el} style={{ height: 300, borderRadius: 6, overflow: 'hidden' }} />
      {note && <p className="map-note" style={{ marginTop: 6 }}>{note}</p>}
    </>
  );
}

// Full width from about where one nucleus fills the card; thinner further out, where a whole cluster's shapes would
// otherwise be mostly line.
function lineWidth(full: number): maplibregl.ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 9, 1, 12, full];
}

// One town's line is clearly heavier than its nuclei's. Town limits are ragged, with many small holes, and a cluster can
// have some thirty towns: seen together, anything but a hairline fills in, so there it thickens only further in.
function townWidth(towns: number): maplibregl.ExpressionSpecification {
  return towns === 1 ? ['interpolate', ['linear'], ['zoom'], 9, 3, 12, 5] : ['interpolate', ['linear'], ['zoom'], 8, 0.6, 9.5, 1.2, 10.5, 3.5, 12, 5];
}

function hasWebGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
