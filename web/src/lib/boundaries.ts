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
}

export const isDrawn = (b: NucleusBoundary) => b.kind === 'drawn' && b.key === null;

function rings(g: BoundaryGeometry): Ring[] {
  return g.type === 'Polygon' ? g.coordinates : g.coordinates.flat();
}

// [[west, south], [east, north]] around every shape, for fitting the map; null with none.
export function boundaryBounds(boundaries: NucleusBoundary[]): [[number, number], [number, number]] | null {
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
  properties: { name: string; drawn: boolean };
}

// One GeoJSON feature per shape. Areas come first, so drawn shapes are painted on top of them.
export function boundaryFeatures(boundaries: NucleusBoundary[]): { type: 'FeatureCollection'; features: BoundaryFeature[] } {
  const ordered = [...boundaries.filter(b => !isDrawn(b)), ...boundaries.filter(isDrawn)];
  return {
    type: 'FeatureCollection',
    features: ordered.map(b => ({ type: 'Feature', geometry: b.geometry, properties: { name: b.name, drawn: isDrawn(b) } })),
  };
}

// The list under the map: each shape's name and what it is, drawn ones first.
export function boundaryList(boundaries: NucleusBoundary[]): { name: string; what: string; drawn: boolean }[] {
  return [...boundaries.filter(isDrawn), ...boundaries.filter(b => !isDrawn(b))]
    .map(b => ({ name: b.name, what: isDrawn(b) ? 'Drawn boundary' : b.kind === 'us_block_group' ? 'Census block group' : 'Area', drawn: isDrawn(b) }));
}
