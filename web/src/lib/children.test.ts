import { describe, expect, test } from 'vitest';
import type { NucleusSummary } from '@/types';
import { childTree, homeTop, type ChildNode } from './children';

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

describe('homeTop (where Home lists a nucleus at the top level, #246)', () => {
  const typed = (nucleus: string, parentNucleus: string, nucleusType: string, locality: string) =>
    ({ nucleus, parentNucleus, nucleusType, locality } as NucleusSummary);
  const rows = [
    typed('North Area', '', 'Area', ''),
    typed('Birch Row', 'North Area', 'Neighborhood', 'Carrboro'),
    typed('Birch Corner', 'Birch Row', 'Neighborhood', 'Carrboro'),
    typed('Maple Court', '', 'Neighborhood', 'Chapel Hill'),
    typed('Maple Annex', 'Maple Court', 'Neighborhood', 'Chapel Hill'),
    typed('Youth Network', '', 'Network', 'Carrboro'),
    typed('Old Spot', '', 'Neighborhood', ''),
    typed('Area Child', 'North Area', '', ''),
    typed('Hidden Parent Child', 'Not Visible', 'Neighborhood', 'Carrboro'),
    typed('Lost Child', 'Not Visible', '', ''),
  ];
  const at = (name: string) => homeTop(rows, rows.find(r => r.nucleus === name)!);
  test('a nucleus with no parent is at the top of its locality, or of the cluster when it has none', () => {
    expect(at('Maple Court')).toBe('Chapel Hill');
    expect(at('Youth Network')).toBe('Carrboro');
    expect(at('North Area')).toBeNull();
    expect(at('Old Spot')).toBeNull();
  });
  test('a nucleus whose parent has no locality (an Area) is also at the top of its own locality', () => {
    expect(at('Birch Row')).toBe('Carrboro');
  });
  test('a nucleus whose parent has a locality is only inside that parent', () => {
    expect(at('Birch Corner')).toBeUndefined();
    expect(at('Maple Annex')).toBeUndefined();
  });
  test('a nucleus with no locality under a parent with none is only inside that parent', () => {
    expect(at('Area Child')).toBeUndefined();
  });
  // Q202: an Area at a locality lists its children there; one in another locality is also at the top of its own.
  test("an Area at a locality: its same-locality children only inside it, others also at their own locality", () => {
    const local = [
      typed('South Area', '', 'Area', 'Carrboro'),
      typed('Cedar Walk', 'South Area', 'Neighborhood', 'Carrboro'),
      typed('Elm Park', 'South Area', 'Neighborhood', 'Chapel Hill'),
      typed('Oak Lane', 'Maple Court', 'Neighborhood', 'Carrboro'),
      typed('Maple Court', '', 'Neighborhood', 'Chapel Hill'),
    ];
    const top = (name: string) => homeTop(local, local.find(r => r.nucleus === name)!);
    expect(top('South Area')).toBe('Carrboro');
    expect(top('Cedar Walk')).toBeUndefined();
    expect(top('Elm Park')).toBe('Chapel Hill');
    // Under a Neighborhood parent, as before: only inside it.
    expect(top('Oak Lane')).toBeUndefined();
  });
  test("a parent the user can't see counts as none", () => {
    expect(at('Hidden Parent Child')).toBe('Carrboro');
    expect(at('Lost Child')).toBeNull();
  });
});
