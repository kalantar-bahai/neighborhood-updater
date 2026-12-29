import { describe, expect, test } from 'vitest';
import { placeFor } from './newActivityPerson';

const place = (type: string, locality: string | null) => ({ id: 'p1', name: 'x', type, locality, cluster: 'c', localityId: null, homeNucleus: null });

describe('placeFor', () => {
  // Confirmed with cluster-notebook 2026-12-03: SRP needs a locality; a neighbourhood's own setting or a locality counts.
  test("the nucleus's own place when it has a locality", () => {
    expect(placeFor(place('SETTING', 'Locality B') as never)).toEqual({ kind: 'here', locationId: 'p1' });
    expect(placeFor(place('LOCALITY', 'Locality A') as never)).toEqual({ kind: 'here', locationId: 'p1' });
  });

  test('an Area, or a nucleus at the cluster, asks which locality', () => {
    expect(placeFor(place('CLUSTER', null) as never)).toEqual({ kind: 'ask' });
    expect(placeFor(null)).toEqual({ kind: 'ask' });
  });
});

