import { describe, expect, test } from 'vitest';
import type { NucleusSummary } from '@/types';
import { childTree, localityRoot, type ChildNode } from './children';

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

describe('localityRoot: the chain', () => {
  const rows = [row('P'), row('A', 'P'), row('A1', 'A ')];
  test('walks to the top, any depth', () => {
    expect(localityRoot(rows, rows[2]).nucleus).toBe('P');
  });
  test('a nucleus whose parent is not in the list is its own top', () => {
    const orphan = row('O', 'Gone');
    expect(localityRoot([orphan], orphan)).toBe(orphan);
  });
  test('a cycle ends', () => {
    const a = row('A', 'B'), b = row('B', 'A');
    expect(['A', 'B']).toContain(localityRoot([a, b], a).nucleus);
  });
});

describe('localityRoot (which locality a nucleus is listed under on Home, #199)', () => {
  const typed = (nucleus: string, parentNucleus: string, nucleusType: string, locality: string) =>
    ({ nucleus, parentNucleus, nucleusType, locality } as NucleusSummary);
  const rows = [
    typed('North Area', '', 'Area', ''),
    typed('Birch Row', 'North Area', 'Neighborhood', 'Carrboro'),
    typed('Birch Corner', 'Birch Row', 'Neighborhood', 'Carrboro'),
    typed('Maple Court', '', 'Neighborhood', 'Chapel Hill'),
    typed('Maple Annex', 'Maple Court', 'Neighborhood', 'Chapel Hill'),
  ];
  test("a neighbourhood under an Area stays in its own locality (an Area spans localities)", () => {
    expect(localityRoot(rows, rows[1]).nucleus).toBe('Birch Row');
    expect(localityRoot(rows, rows[2]).nucleus).toBe('Birch Row');
  });
  test('otherwise, the top of the chain', () => {
    expect(localityRoot(rows, rows[4]).nucleus).toBe('Maple Court');
    expect(localityRoot(rows, rows[0]).nucleus).toBe('North Area');
  });
});
