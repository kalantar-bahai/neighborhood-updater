import { describe, expect, test } from 'vitest';
import type { NucleusSummary } from '@/types';
import { childTree, homeLocality, rootOf, type ChildNode } from './children';

const row = (nucleus: string, parentNucleus = ''): NucleusSummary => ({ nucleus, parentNucleus } as NucleusSummary);
const names = (nodes: ChildNode[]) => nodes.map(n => n.row.nucleus);

describe('childTree', () => {
  test('direct children, sorted by name', () => {
    expect(names(childTree([row('P'), row('b', 'P'), row('a', 'P'), row('x', 'Q')], 'P'))).toEqual(['a', 'b']);
  });
  test('grandchildren nest', () => {
    const tree = childTree([row('P'), row('A', 'P'), row('A1', 'A')], 'P');
    expect(names(tree)).toEqual(['A']);
    expect(names(tree[0].children)).toEqual(['A1']);
    expect(tree[0].children[0].children).toEqual([]);
  });
  test('no children', () => {
    expect(childTree([row('P'), row('A', 'P')], 'Z')).toEqual([]);
  });
  test('parent name is trimmed', () => {
    expect(names(childTree([row('P'), row('A', ' P ')], 'P'))).toEqual(['A']);
  });
  test('self-parent is not its own child', () => {
    expect(childTree([row('P', 'P')], 'P')).toEqual([]);
  });
  test('a cycle ends', () => {
    const tree = childTree([row('A', 'B'), row('B', 'A')], 'A');
    expect(names(tree)).toEqual(['B']);
    expect(tree[0].children).toEqual([]);
  });
});

describe('rootOf: the chain', () => {
  const rows = [row('P'), row('A', 'P'), row('A1', 'A ')];
  test('walks to the top, any depth', () => {
    expect(rootOf(rows, rows[2]).nucleus).toBe('P');
  });
  test('a nucleus whose parent is not in the list is its own top', () => {
    const orphan = row('O', 'Gone');
    expect(rootOf([orphan], orphan)).toBe(orphan);
  });
  test('a cycle ends', () => {
    const a = row('A', 'B'), b = row('B', 'A');
    expect(['A', 'B']).toContain(rootOf([a, b], a).nucleus);
  });
});

describe('homeLocality (where Home lists a nucleus, #241, #243)', () => {
  const typed = (nucleus: string, parentNucleus: string, nucleusType: string, locality: string) =>
    ({ nucleus, parentNucleus, nucleusType, locality } as NucleusSummary);
  const rows = [
    typed('North Area', '', 'Area', ''),
    typed('Birch Row', 'North Area', 'Neighborhood', 'Carrboro'),
    typed('Birch Corner', 'Birch Row', 'Neighborhood', 'Carrboro'),
    typed('Maple Court', '', 'Neighborhood', 'Chapel Hill'),
    typed('Maple Annex', 'Maple Court', 'Neighborhood', ''),
    typed('Youth Network', '', 'Network', 'Carrboro'),
    typed('Old Spot', '', 'Neighborhood', ''),
    typed('Untyped', '', '', 'Chapel Hill'),
  ];
  const at = (name: string) => homeLocality(rows, rows.find(r => r.nucleus === name)!);
  test('a top-level nucleus with no locality is listed at the cluster, whatever its type (#243)', () => {
    expect(at('North Area')).toBeNull();
    expect(at('Old Spot')).toBeNull();
  });
  test('a top-level nucleus with a locality is listed there, whatever its type (#243)', () => {
    expect(at('Youth Network')).toBe('Carrboro');
    expect(at('Maple Court')).toBe('Chapel Hill');
    expect(at('Untyped')).toBe('Chapel Hill');
  });
  test('children, any depth and any locality, are listed with the top of their chain', () => {
    expect(at('Birch Row')).toBeNull();
    expect(at('Birch Corner')).toBeNull();
  });
  // A pocket has a locality by definition (owner, 2026-12-02); a child without one is listed with its parent all the same.
  test('a child is listed with its parent even when its own locality is missing', () => {
    expect(at('Maple Annex')).toBe('Chapel Hill');
  });
});
