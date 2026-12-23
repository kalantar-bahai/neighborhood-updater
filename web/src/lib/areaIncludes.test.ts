import { describe, expect, test } from 'vitest';
import { includeChanges, includeWhere, pickerRows } from './areaIncludes';

// Made-up nuclei: pieces of one lived neighbourhood (N) in three block-group nuclei.
const a = { id: 'n1', name: 'Alder - N', parentName: 'Alder', locality: 'Elmtown' };
const b = { id: 'n2', name: 'Birch - N', parentName: null, locality: 'Elmtown' };
const c = { id: 'n3', name: 'Cedar - N', parentName: null, locality: null };

describe('Area includes (#550)', () => {
  test('where each really sits: its parent, else its locality', () => {
    expect(includeWhere(a)).toBe('Alder');
    expect(includeWhere(b)).toBe('Elmtown');
    expect(includeWhere(c)).toBeNull();
  });

  test('the picker lists what is included (ticked) and what may be added, by name, filtered', () => {
    expect(pickerRows([b], [c, a], '').map(r => [r.id, r.ticked])).toEqual([['n1', false], ['n2', true], ['n3', false]]);
    expect(pickerRows([b], [c, a], ' alder ').map(r => r.id)).toEqual(['n1']);
  });

  test('what Save sends: the newly ticked, and the unticked that were included', () => {
    expect(includeChanges(['n2'], new Set(['n1']))).toEqual({ add: ['n1'], remove: ['n2'] });
    expect(includeChanges(['n2'], new Set(['n2']))).toEqual({ add: [], remove: [] });
  });
});
