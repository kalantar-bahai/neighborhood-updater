import { describe, it, expect } from 'vitest';
import type { NucleusSummary } from '@/types';
import type { ChildNode } from './children';
import { placeNuclei } from './placeNuclei';

const row = (id: string, parentNucleus = ''): NucleusSummary => ({
  id, nucleus: id.toUpperCase(), parentNucleus, grouping: '', cluster: 'NC-1 Example', locality: '', localityId: '', nucleusType: 'Neighborhood',
  srpState: null, srpAction: null, srpChanged: false, hostsPlusFacilitators: null, stage: '',
});
const names = (nodes: ChildNode[]): unknown[] => nodes.map(n => (n.children.length ? [n.row.nucleus, names(n.children)] : n.row.nucleus));

describe('placeNuclei', () => {
  it('lists the place’s nuclei by name, children inside their parent', () => {
    const rows = [row('c'), row('b', 'A'), row('a'), row('elsewhere')];
    expect(names(placeNuclei(rows, ['a', 'b', 'c']).nodes)).toEqual([['A', ['B']], 'C']);
  });
  it('lists a child on its own when its parent is in another place, and leaves out a child that is elsewhere', () => {
    const rows = [row('area'), row('b', 'AREA'), row('far', 'B')];
    expect(names(placeNuclei(rows, ['b']).nodes)).toEqual(['B']);
  });
  it('never loses nuclei that are each other’s parents', () => {
    const rows = [row('a', 'B'), row('b', 'A'), row('c')];
    expect(names(placeNuclei(rows, ['a', 'b', 'c']).nodes)).toEqual([['A', ['B']], 'C']);
  });
  it('counts those this user cannot see', () => {
    expect(placeNuclei([row('a')], ['a', 'x', 'y']).unseen).toBe(2);
  });
});
