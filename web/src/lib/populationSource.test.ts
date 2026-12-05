import { describe, expect, it } from 'vitest';
import { populationSourceNote } from './populationSource';

const ACS = 'ACS 5-year estimate 2020-2024 (released 2025), census block group acs_pop';

describe('populationSourceNote', () => {
  it('shortens an ACS source to "Census estimate (ACS 2020–2024)", with the full text for hover', () => {
    expect(populationSourceNote(ACS)).toEqual({ text: 'Census estimate (ACS 2020–2024)', title: ACS });
  });

  it('shows nothing when there is no source (entered by hand or read from SRP)', () => {
    expect(populationSourceNote(null)).toBeNull();
    expect(populationSourceNote(undefined)).toBeNull();
    expect(populationSourceNote('  ')).toBeNull();
  });

  it('shows any other source as given', () => {
    expect(populationSourceNote('County survey 2023')).toEqual({ text: 'County survey 2023', title: 'County survey 2023' });
  });
});
