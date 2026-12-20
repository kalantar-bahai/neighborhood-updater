import { describe, expect, it } from 'vitest';
import { boundaryBounds, boundaryFeatures, drawableBoundaries, isDrawn, nucleiAt, outlineFeatures, type NucleusBoundary, type TownOutline } from './boundaries';

const ring = (x: number, y: number, d = 1) => [[[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]]];
const square = (x: number, y: number, d = 1): NucleusBoundary['geometry'] => ({ type: 'Polygon', coordinates: ring(x, y, d) });

const drawn: NucleusBoundary = { kind: 'drawn', source: 'test', name: 'Cedar Walk', key: null, geometry: square(-79, 35), validFrom: '2026-12-01T00:00:00Z' };
const area: NucleusBoundary = {
  kind: 'us_block_group', source: 'test', name: 'Block Group 1', key: '000000000001',
  geometry: { type: 'MultiPolygon', coordinates: [ring(-80, 34, 0.5), ring(-78.5, 36, 0.25)] },
  validFrom: '2026-12-01T00:00:00Z',
};

describe('isDrawn', () => {
  it('is true only for a drawn shape without a key', () => {
    expect(isDrawn(drawn)).toBe(true);
    expect(isDrawn(area)).toBe(false);
    expect(isDrawn({ ...drawn, key: 'x' })).toBe(false);
    // Any other kind counts as an area (cluster-notebook 2026-12-04).
    expect(isDrawn({ ...drawn, kind: 'something_new' })).toBe(false);
  });
});

describe('boundaryBounds', () => {
  it('spans every polygon of every boundary', () => {
    expect(boundaryBounds([drawn, area])).toEqual([[-80, 34], [-78, 36.25]]);
  });
  it('is null with no boundaries', () => {
    expect(boundaryBounds([])).toBeNull();
  });
});

describe('boundaryFeatures', () => {
  it('makes one feature per boundary, marking the drawn ones, areas first so drawn shapes sit on top', () => {
    const fc = boundaryFeatures([drawn, area]);
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features.map(f => [f.properties.name, f.properties.drawn])).toEqual([['Block Group 1', false], ['Cedar Walk', true]]);
    expect(fc.features[1].geometry).toBe(drawn.geometry);
  });
});

// Tapping a place's map (#497): shapes can overlap, and one can belong to several nuclei.
describe('nucleiAt', () => {
  const cedar = { id: 'n1', name: 'Cedar Walk' }, birch = { id: 'n2', name: 'Birch Row' };
  const shapes = [{ ...area, nuclei: [birch, cedar] }, { ...drawn, nuclei: [cedar] }];

  it('names each nucleus under the tap once, those of the shape on top first', () => {
    const tapped = boundaryFeatures(shapes).features.map(f => f.properties.shape);
    expect(nucleiAt(shapes, [...tapped].reverse())).toEqual([cedar, birch]);
    expect(nucleiAt(shapes, [0])).toEqual([birch, cedar]);
  });
  it("is empty for a nucleus's own map, whose shapes name nobody, and for nothing tapped", () => {
    expect(nucleiAt([drawn], [0])).toEqual([]);
    expect(nucleiAt(shapes, [])).toEqual([]);
  });
});

describe("a town's outline (#520)", () => {
  const town: TownOutline = { source: 'test', name: 'Sampleton', geometry: square(-81, 33, 5), validFrom: '2026-12-01T00:00:00Z' };
  it('is fitted on the map with the nuclei, or alone', () => {
    expect(boundaryBounds([drawn, town])).toEqual([[-81, 33], [-76, 38]]);
    expect(boundaryBounds([town])).toEqual([[-81, 33], [-76, 38]]);
  });
  it('is drawn apart from the nuclei, skipped when it cannot be', () => {
    expect(outlineFeatures([town]).features.map(f => f.geometry)).toEqual([town.geometry]);
    expect(drawableBoundaries([town, { ...town, geometry: null as never }])).toEqual({ shown: [town], skipped: 1 });
  });
});

describe('drawableBoundaries', () => {
  const poly = { type: 'Polygon', coordinates: ring(-79.5, 35) };
  const withGeometry = (geometry: unknown) => ({ ...drawn, geometry } as unknown as NucleusBoundary);

  it('keeps Polygons and MultiPolygons in lng/lat', () => {
    expect(drawableBoundaries([drawn, area])).toEqual({ shown: [drawn, area], skipped: 0 });
  });
  it('reads a geometry sent as a JSON string or wrapped in a Feature', () => {
    expect(drawableBoundaries([withGeometry(JSON.stringify(poly))]).shown[0].geometry).toEqual(poly);
    expect(drawableBoundaries([withGeometry({ type: 'Feature', properties: {}, geometry: poly })]).shown[0].geometry).toEqual(poly);
  });
  it('keeps 3D positions', () => {
    const z = { type: 'Polygon', coordinates: [ring(-79.5, 35)[0].map(([x, y]) => [x, y, 0])] };
    expect(drawableBoundaries([withGeometry(z)]).skipped).toBe(0);
  });
  it('skips what cannot be drawn instead of failing', () => {
    const projected = { type: 'Polygon', coordinates: [[[1980000, 760000], [1990000, 760000], [1990000, 770000], [1980000, 760000]]] };
    const bad = [projected, { type: 'Point', coordinates: [-79, 35] }, { type: 'Polygon', coordinates: [] }, null, 'not json', { type: 'Polygon', coordinates: [[['a', 'b']]] }];
    expect(drawableBoundaries([drawn, ...bad.map(withGeometry)])).toEqual({ shown: [drawn], skipped: bad.length });
  });
});
