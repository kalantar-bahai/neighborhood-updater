import { describe, expect, it } from 'vitest';
import type { NucleusSummary } from '@/types';
import { homeClusters, localityNames, opensOneNucleus, placeIdFor, type OpenablePlace } from './homePlaces';

const row = (nucleus: string, cluster: string, grouping = 'North') => ({ nucleus, cluster, grouping }) as NucleusSummary;
const A = { id: 'c1', name: 'NC-1 Example' };
const places: OpenablePlace[] = [
  { id: 'c1', name: 'NC-1 Example', type: 'CLUSTER', cluster: A },
  { id: 'l1', name: 'Sampleton', type: 'LOCALITY', cluster: A },
  { id: 'l2', name: 'Birchtown', type: 'LOCALITY', cluster: { id: 'c2', name: 'NC-2 Other' } },
];

describe('the places on Home', () => {
  it('finds the page of a cluster or a locality, in its own cluster only', () => {
    expect(placeIdFor(places, 'NC-1 Example')).toBe('c1');
    expect(placeIdFor(places, 'NC-1 Example', 'Sampleton')).toBe('l1');
    expect(placeIdFor(places, 'NC-2 Other', 'Sampleton')).toBeNull();
    // A role at one locality doesn't open its cluster.
    expect(placeIdFor(places, 'NC-2 Other')).toBeNull();
  });
  it('lists localities with no nucleus the user can read, when they can open them', () => {
    expect(localityNames(['Zed', 'Sampleton'], places, 'NC-1 Example')).toEqual(['Sampleton', 'Zed']);
    expect(localityNames([], places, 'NC-2 Other')).toEqual(['Birchtown']);
  });
  it('has every cluster with a nucleus or a place, under its grouping', () => {
    expect(homeClusters([row('Beta', 'NC-1 Example'), row('Alpha', 'NC-1 Example')], places)).toEqual([
      { grouping: 'North', clusters: [{ name: 'NC-1 Example', rows: [row('Alpha', 'NC-1 Example'), row('Beta', 'NC-1 Example')] }] },
      { grouping: 'Unspecified', clusters: [{ name: 'NC-2 Other', rows: [] }] },
    ]);
    expect(homeClusters([], [])).toEqual([]);
  });
  it('goes straight to a nucleus only when it is all the user has', () => {
    expect(opensOneNucleus(1, 0)).toBe(true);
    expect(opensOneNucleus(1, 1)).toBe(false);
    expect(opensOneNucleus(0, 1)).toBe(false);
    expect(opensOneNucleus(2, 0)).toBe(false);
  });
});
