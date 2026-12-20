import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

// The owner chose B (Q99): the card's small map moves with one finger. A (a still map that opens full screen) and the
// "Try A / Try B" switch are gone, with the choice each device remembered.
const src = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

describe('Map card: B only (Q99)', () => {
  test('no switch, no remembered choice, no full-screen map', () => {
    const card = src('./MapCard.tsx');
    expect(card).not.toMatch(/mapMode|Try \{|map-full|map-still|openFull|isAdmin/);
    expect(existsSync(new URL('../../lib/mapMode.ts', import.meta.url))).toBe(false);
  });

  test('the map has one view: it moves in the card', () => {
    expect(src('./BoundaryMap.tsx')).not.toMatch(/MapView|'still'|'full'/);
    expect(src('../../app/globals.css')).not.toMatch(/\.map-(still|open-hint|full|test|list|swatch|what)/);
  });

  // Owner, 2026-12-13: "Area: 0.42 sq mi" stays; the line saying how it was measured goes, whatever the source.
  test('the area without where it came from', () => {
    const card = src('./MapCard.tsx');
    expect(card).toMatch(/map-area/);
    expect(card).not.toMatch(/areaNote|SourceNoteLine/);
  });

  // #497: a locality's and the cluster's page use the same card, not a copy.
  test('one map card for a nucleus and a place', () => {
    for (const page of ['../DetailView.tsx', '../PlaceView.tsx']) expect(src(page)).toMatch(/import MapCard from '\.\/detail\/MapCard'/);
  });

  test('no list under the map; the map has a name only screen readers hear', () => {
    expect(src('./MapCard.tsx')).not.toMatch(/map-list|boundaryList|Drawn boundary/);
    expect(src('../../lib/boundaries.ts')).not.toMatch(/boundaryList|Drawn boundary|Census block group/);
    expect(src('./MapCard.tsx')).toMatch(/label=\{`Map of \$\{name\}`\}/);
    // MapLibre's canvas is already the map's region; it gets the name, so there's one region, not two.
    expect(src('./BoundaryMap.tsx')).toMatch(/getCanvas\(\)\.setAttribute\('aria-label', label\)/);
    expect(src('./BoundaryMap.tsx')).not.toMatch(/role="region"/);
  });
});
