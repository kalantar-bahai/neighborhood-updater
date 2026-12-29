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
    typed('North Area', '', 'Network', ''),
    typed('Birch Row', 'North Area', 'Neighborhood', 'Locality A'),
    typed('Birch Corner', 'Birch Row', 'Neighborhood', 'Locality A'),
    typed('Maple Court', '', 'Neighborhood', 'Locality B'),
    typed('Maple Annex', 'Maple Court', 'Neighborhood', 'Locality B'),
    typed('Youth Network', '', 'Network', 'Locality A'),
    typed('Old Spot', '', 'Neighborhood', ''),
    typed('Area Child', 'North Area', '', ''),
    typed('Hidden Parent Child', 'Not Visible', 'Neighborhood', 'Locality A'),
    typed('Lost Child', 'Not Visible', '', ''),
  ];
  const at = (name: string) => homeTop(rows, rows.find(r => r.nucleus === name)!);
  test('a nucleus with no parent is at the top of its locality, or of the cluster when it has none', () => {
    expect(at('Maple Court')).toBe('Locality B');
    expect(at('Youth Network')).toBe('Locality A');
    expect(at('North Area')).toBeNull();
    expect(at('Old Spot')).toBeNull();
  });
  test('a nucleus whose parent has no locality (one at the cluster) is also at the top of its own locality', () => {
    expect(at('Birch Row')).toBe('Locality A');
  });
  test('a nucleus whose parent has a locality is only inside that parent', () => {
    expect(at('Birch Corner')).toBeUndefined();
    expect(at('Maple Annex')).toBeUndefined();
  });
  test('a nucleus with no locality under a parent with none is only inside that parent', () => {
    expect(at('Area Child')).toBeUndefined();
  });
  // #550: an Area includes nuclei instead of parenting them, so Home has no Area rule. An old child of an Area (none
  // can be made now) is listed as under any parent with a locality: only inside it.
  test('an Area as a parent gets no rule of its own', () => {
    const local = [typed('South Area', '', 'Area', 'Locality A'), typed('Elm Park', 'South Area', 'Neighborhood', 'Locality B')];
    expect(homeTop(local, local[0])).toBe('Locality A');
    expect(homeTop(local, local[1])).toBeUndefined();
  });
  test("a parent the user can't see counts as none", () => {
    expect(at('Hidden Parent Child')).toBe('Locality A');
    expect(at('Lost Child')).toBeNull();
  });
});
