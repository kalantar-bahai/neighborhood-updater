import { describe, expect, test } from 'vitest';
import { formatTree } from './browser.mjs';

describe('formatTree', () => {
  test('indents two spaces a level, in the order given', () => {
    expect(formatTree([
      { depth: 0, text: 'Example Cluster' },
      { depth: 1, text: 'Locality B' },
      { depth: 2, text: 'Maple Court' },
      { depth: 3, text: 'Maple Annex' },
    ])).toBe('Example Cluster\n  Locality B\n    Maple Court\n      Maple Annex');
  });

  test('is empty for no entries', () => {
    expect(formatTree([])).toBe('');
  });
});
