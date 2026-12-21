// A nucleus's boundaries on the map (map step 5, #297). Confirmed with cluster-notebook 2026-12-04 (their #261):
// Nucleus.boundaries lists the nucleus's current shapes, drawn ones first, then areas; never null ([] when none).
// geometry is a parsed GeoJSON Polygon or MultiPolygon, [lng, lat] in EPSG:4326. kind is "drawn" or
// "us_block_group" today; any other kind, or any shape with a key, is an area. source is a label only.
type Ring = number[][];
export type BoundaryGeometry =
  | { type: 'Polygon'; coordinates: Ring[] }
  | { type: 'MultiPolygon'; coordinates: Ring[][] };

export interface NucleusBoundary {
  kind: string;
  source: string;
  name: string;
  key: string | null;
  geometry: BoundaryGeometry;
  validFrom: string;
  // On a place's map only (#497): the nuclei the shape belongs to. Confirmed with cluster-notebook 2026-12-20 (their #547):
  // each shape comes once, so one can have several, and a nucleus can be under several shapes.
  nuclei?: ShapeNucleus[];
}

// A place's own outline: a locality's town limits (#520), a cluster's border from its counties (#540). Not a nucleus.
export interface TownOutline { source: string; name: string; geometry: BoundaryGeometry; validFrom: string }

export interface ShapeNucleus { id: string; name: string }

export const isDrawn = (b: NucleusBoundary) => b.kind === 'drawn' && b.key === null;

function rings(g: BoundaryGeometry): Ring[] {
  return g.type === 'Polygon' ? g.coordinates : g.coordinates.flat();
}

// [[west, south], [east, north]] around every shape, for fitting the map; null with none.
export function boundaryBounds(boundaries: { geometry: BoundaryGeometry }[]): [[number, number], [number, number]] | null {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const b of boundaries) {
    for (const ring of rings(b.geometry)) {
      for (const [x, y] of ring) {
        if (x < w) w = x; if (x > e) e = x;
        if (y < s) s = y; if (y > n) n = y;
      }
    }
  }
  return w === Infinity ? null : [[w, s], [e, n]];
}

export interface BoundaryFeature {
  type: 'Feature';
  geometry: BoundaryGeometry;
  // shape: its place in the list the features were made from, to find it again when it is tapped.
  properties: { name: string; drawn: boolean; shape: number };
}

// One GeoJSON feature per shape. Areas come first, so drawn shapes are painted on top of them.
export function boundaryFeatures(boundaries: NucleusBoundary[]): { type: 'FeatureCollection'; features: BoundaryFeature[] } {
  const all = boundaries.map((b, shape) => ({ b, shape }));
  const ordered = [...all.filter(({ b }) => !isDrawn(b)), ...all.filter(({ b }) => isDrawn(b))];
  return {
    type: 'FeatureCollection',
    features: ordered.map(({ b, shape }) => ({ type: 'Feature', geometry: b.geometry, properties: { name: b.name, drawn: isDrawn(b), shape } })),
  };
}

export function outlineFeatures(outlines: TownOutline[]) {
  return { type: 'FeatureCollection' as const, features: outlines.map(o => ({ type: 'Feature' as const, geometry: o.geometry, properties: {} })) };
}

// The nuclei of the tapped shapes (top one first), each once.
export function nucleiAt(boundaries: NucleusBoundary[], shapes: number[]): ShapeNucleus[] {
  const found = new Map<string, ShapeNucleus>();
  for (const n of shapes.flatMap(i => boundaries[i]?.nuclei ?? [])) if (!found.has(n.id)) found.set(n.id, n);
  return [...found.values()];
}

// Shapes as the map can draw them (#299). Confirmed with cluster-notebook 2026-12-05: imported geometry is a 2D
// Polygon or MultiPolygon object in lng/lat. Anything else (a string, a Feature wrapper, positions outside lng/lat)
// is read where it can be and otherwise skipped, so one bad shape never takes the page down.
function asGeometry(g: unknown): BoundaryGeometry | null {
  if (typeof g === 'string') {
    try { return asGeometry(JSON.parse(g)); } catch { return null; }
  }
  if (!g || typeof g !== 'object') return null;
  const o = g as { type?: unknown; geometry?: unknown; coordinates?: unknown };
  if (o.type === 'Feature') return asGeometry(o.geometry);
  const position = (p: unknown) => Array.isArray(p) && p.length >= 2
    && typeof p[0] === 'number' && typeof p[1] === 'number' && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90;
  const ring = (r: unknown) => Array.isArray(r) && r.length >= 4 && r.every(position);
  const polygon = (p: unknown) => Array.isArray(p) && p.length >= 1 && p.every(ring);
  if (o.type === 'Polygon' && polygon(o.coordinates)) return o as BoundaryGeometry;
  if (o.type === 'MultiPolygon' && Array.isArray(o.coordinates) && o.coordinates.length >= 1 && o.coordinates.every(polygon)) return o as BoundaryGeometry;
  return null;
}

export function drawableBoundaries<T extends { geometry: BoundaryGeometry }>(boundaries: T[]): { shown: T[]; skipped: number } {
  const shown: T[] = [];
  for (const b of boundaries) {
    const geometry = asGeometry(b.geometry);
    if (geometry) shown.push(geometry === b.geometry ? b : { ...b, geometry });
  }
  return { shown, skipped: boundaries.length - shown.length };
}
