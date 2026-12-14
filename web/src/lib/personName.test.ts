import { describe, expect, test } from 'vitest';
import { individualDisplayName } from './personName';

const n = (firstName: string | null, familyName: string | null, middleNames: string | null = null, nickname: string | null = null) => ({ id: 'p1', firstName, familyName, middleNames, nickname });

// Owner 2026-12-14: a family name isn't required (SRP takes a blank one), so names without one must read well.
describe('individualDisplayName', () => {
  test('no family name: the first name alone, with no stray space and never "null"', () => {
    expect(individualDisplayName(n('Ana', null))).toBe('Ana');
    expect(individualDisplayName(n('Ana', ''))).toBe('Ana');
    expect(individualDisplayName(n('Ana', '  '))).toBe('Ana');
    expect(individualDisplayName(n('Ana', ' ', 'Maria', 'Annie'))).toBe('Ana Maria (Annie)');
  });
  test('the usual name', () => expect(individualDisplayName(n('Ana', 'Lopez', 'Maria'))).toBe('Ana Maria Lopez'));
  test('nothing at all', () => expect(individualDisplayName(n(null, ' '))).toBe('(unnamed)'));
});
