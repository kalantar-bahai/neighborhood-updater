import { describe, expect, it } from 'vitest';
import { MAKEUP_LEGEND, areaText, sourceNote } from './sourceNote';

const ACS = 'ACS 5-year estimate 2020-2024 (released 2025), census block group acs_pop';

describe('sourceNote', () => {
  it('shortens an ACS source to "Census estimate (ACS 2020–2024)", with the full text for hover', () => {
    expect(sourceNote(ACS)).toEqual({ text: 'Census estimate (ACS 2020–2024)', title: ACS });
    expect(sourceNote('ACS 2020–2024 B11001')?.text).toBe('Census estimate (ACS 2020–2024)');
  });

  it('shows nothing when there is no source (entered by hand or read from SRP)', () => {
    expect(sourceNote(null)).toBeNull();
    expect(sourceNote(undefined)).toBeNull();
    expect(sourceNote('  ')).toBeNull();
  });

  it('shows any other source as given', () => {
    expect(sourceNote('Measured from the drawn boundary')).toEqual({ text: 'Measured from the drawn boundary', title: 'Measured from the drawn boundary' });
  });
});

describe('areaText', () => {
  it('reads "Area: 0.42 sq mi", two decimals', () => {
    expect(areaText(0.42)).toBe('Area: 0.42 sq mi');
    expect(areaText(1.5)).toBe('Area: 1.50 sq mi');
    expect(areaText(12.345)).toBe('Area: 12.35 sq mi');
  });

  it('is null when the area was not measured (null is not 0)', () => {
    expect(areaText(null)).toBeNull();
    expect(areaText(undefined)).toBeNull();
  });

  it('keeps a real zero', () => {
    expect(areaText(0)).toBe('Area: 0.00 sq mi');
  });
});

describe('MAKEUP_LEGEND', () => {
  it("is the owner's wording", () => {
    expect(MAKEUP_LEGEND).toBe('W White · B Black · A Asian (each not Hispanic) · H Hispanic or Latino (any race) · O everyone else, incl. two or more races');
  });
});
