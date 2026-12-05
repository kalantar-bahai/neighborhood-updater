import { describe, expect, it } from 'vitest';
import { collapseCredit } from './mapCredit';

function credit(...classes: string[]) {
  const set = new Set(classes);
  return { classList: { contains: (c: string) => set.has(c), remove: (c: string) => { set.delete(c); } }, set };
}

describe('collapseCredit', () => {
  it('collapses a shown compact credit to its (i)', () => {
    const el = credit('maplibregl-ctrl-attrib', 'maplibregl-compact', 'maplibregl-compact-show');
    expect(collapseCredit(el)).toBe(true);
    expect(el.set.has('maplibregl-compact-show')).toBe(false);
    expect(el.set.has('maplibregl-compact')).toBe(true);
  });

  it('leaves a credit that is not compact (or already collapsed) alone', () => {
    const wide = credit('maplibregl-ctrl-attrib', 'maplibregl-compact-show');
    expect(collapseCredit(wide)).toBe(false);
    expect(wide.set.has('maplibregl-compact-show')).toBe(true);
    expect(collapseCredit(credit('maplibregl-compact'))).toBe(false);
  });

  it('does nothing when the map has no credit', () => {
    expect(collapseCredit(null)).toBe(false);
  });
});
