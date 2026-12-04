import { describe, test, expect } from 'vitest';
import { AGE_RANGE_ERROR, agePreview, bornAboutText, yearFromAge } from './estimatedAge';

const today = '2026-12-04';

describe('yearFromAge', () => {
  test('this year minus the age', () => {
    expect(yearFromAge('30', today)).toBe(1996);
    expect(yearFromAge(' 8 ', today)).toBe(2018);
    expect(yearFromAge('0', today)).toBe(2026);
    expect(yearFromAge('120', today)).toBe(1906);
  });
  test('nothing typed', () => {
    expect(yearFromAge('', today)).toBeNull();
    expect(yearFromAge('   ', today)).toBeNull();
  });
  test.each(['-1', '121', '7.5', 'ten', '30 years', '1e2'])('%j is out of range', text => {
    expect(yearFromAge(text, today)).toBe('invalid');
  });
});

describe('agePreview and bornAboutText', () => {
  test('shows the year it works out', () => {
    expect(bornAboutText(1996)).toBe('→ born about 1996');
    expect(agePreview('30', today)).toBe('est. age 30 → born about 1996');
  });
  test('nothing for an empty or bad age', () => {
    expect(agePreview('', today)).toBeNull();
    expect(agePreview('130', today)).toBeNull();
  });
  test('the range message', () => {
    expect(AGE_RANGE_ERROR).toBe('Enter an age from 0 to 120.');
  });
});
