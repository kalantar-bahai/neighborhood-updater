import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { getCreatePlaces } from './activities';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const sent = () => {
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  return { q: (body.query as string).replace(/\s+/g, ' '), vars: body.variables };
};

describe('getCreatePlaces', () => {
  test('asks for every nucleus and place in one request and keeps only those the caller may start one in', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: {
      n0: { name: 'Birch Row', nucleusType: 'Neighborhood', activityCreateAllowed: true, activityPeopleNotInSrpAllowed: true },
      n1: { name: 'Cedar Walk', nucleusType: 'Neighborhood', activityCreateAllowed: false, activityPeopleNotInSrpAllowed: false },
      n2: null,
      n3: { name: 'Example Area', nucleusType: 'Area', activityCreateAllowed: true, activityPeopleNotInSrpAllowed: false },
      p0: { id: 'loc1', name: 'Locality A', type: 'LOCALITY', cluster: { name: 'Example Cluster' }, canEditActivities: true, activityPeopleNotInSrpAllowed: false },
      p1: { id: 'cl1', name: 'Example Cluster', type: 'CLUSTER', cluster: { name: 'Example Cluster' }, canEditActivities: true, activityPeopleNotInSrpAllowed: false },
      p2: { id: 'loc2', name: 'Hollyfield', type: 'LOCALITY', cluster: { name: 'Example Cluster' }, canEditActivities: false, activityPeopleNotInSrpAllowed: false },
    } }));
    expect(await getCreatePlaces(['Birch Row', 'Cedar Walk', 'Gone', 'Example Area'], ['loc1', 'cl1', 'loc2'])).toEqual([
      { owner: { nucleus: 'Birch Row' }, name: 'Birch Row', peopleNotInSrpAllowed: true },
      { owner: { place: 'loc1', name: 'Locality A', cluster: 'Example Cluster' }, name: 'Locality A', peopleNotInSrpAllowed: false },
    ]);
    const { q, vars } = sent();
    expect(vars).toEqual({ n0: 'Birch Row', n1: 'Cedar Walk', n2: 'Gone', n3: 'Example Area', p0: 'loc1', p1: 'cl1', p2: 'loc2' });
    expect(q).toContain('n0: nucleus(name: $n0) { name nucleusType activityCreateAllowed activityPeopleNotInSrpAllowed }');
    expect(q).toContain('p2: place(id: $p2) { id name type cluster { name } canEditActivities activityPeopleNotInSrpAllowed }');
    expect(q).toContain('query CreatePlaces($n0: String!, $n1: String!, $n2: String!, $n3: String!, $p0: String!, $p1: String!, $p2: String!)');
  });

  test('sends nothing when there is nothing to ask about', async () => {
    expect(await getCreatePlaces([], [])).toEqual([]);
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
