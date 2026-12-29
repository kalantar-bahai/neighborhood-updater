import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { addAreaCounties, addAreaIncludes, addAreaLocalities, getAreaIncludes, getIncludeCandidates, removeAreaCounties, removeAreaIncludes, removeAreaLocalities } from './areas';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const body = () => JSON.parse(mockFetch.mock.calls[0][1].body as string) as { query: string; variables: Record<string, unknown> };
const flat = (q: string) => q.replace(/\s+/g, ' ');
const birch = { id: 'n1', name: 'Birch Row - N', parentName: 'Birch Row', locality: 'Elmtown' };
const locA = { id: 'l1', name: 'Locality A', nucleusCount: 3, peopleNotInNucleus: 41, byName: true, county: null };
const countyC = { name: 'County C', localityCount: 4 };

// #550 (cluster-notebook #595): what an Area includes, what the caller may add, and changing it.
describe('area includes', () => {
  test('reads an Area by name: its id and includes, without the candidates', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { id: 'a1', includes: { nuclei: [birch], others: 2 }, includedLocalities: [locA], includedCounties: [countyC] } } }));
    expect(await getAreaIncludes('North Side')).toEqual({ id: 'a1', includes: { nuclei: [birch], others: 2, localities: [locA], counties: [countyC] } });
    const { query, variables } = body();
    expect(variables).toEqual({ name: 'North Side' });
    expect(flat(query)).toContain('nucleus(name: $name) { id includes { nuclei { id name parentName locality } others } includedLocalities { id name nucleusCount peopleNotInNucleus byName county } includedCounties { name localityCount } }');
    expect(query).not.toContain('includeCandidates');
  });

  // A failing candidate search must not hide what the Area includes, so it is its own request.
  test('reads the candidates on their own', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { includeCandidates: [birch], localityCandidates: [{ id: 'l2', name: 'Locality B' }], countyCandidates: [countyC] } } }));
    expect(await getIncludeCandidates('North Side')).toEqual({ nuclei: [birch], localities: [{ id: 'l2', name: 'Locality B' }], counties: [countyC] });
    const { query, variables } = body();
    expect(variables).toEqual({ name: 'North Side' });
    expect(flat(query)).toContain('nucleus(name: $name) { includeCandidates { id name parentName locality } localityCandidates { id name } countyCandidates { name localityCount } }');
    expect(query).not.toContain('includes {');
  });

  test('no candidates for an unknown name', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    expect(await getIncludeCandidates('Nowhere')).toBeNull();
  });

  test('an unknown name is null', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    expect(await getAreaIncludes('Nowhere')).toBeNull();
  });

  test.each([
    ['add', addAreaIncludes, 'addAreaIncludes'],
    ['remove', removeAreaIncludes, 'removeAreaIncludes'],
  ] as const)('%s sends the Area and the nuclei', async (_, fn, field) => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { [field]: { id: 'a1' } } }));
    await fn('a1', ['n1', 'n2']);
    const { query, variables } = body();
    expect(variables).toEqual({ areaId: 'a1', nucleusIds: ['n1', 'n2'] });
    expect(flat(query)).toContain('($areaId: String!, $nucleusIds: [String!]!)');
    expect(flat(query)).toContain(`${field}(areaId: $areaId, nucleusIds: $nucleusIds) { id }`);
  });

  // #626 (cluster-notebook #742): a cluster Area may include whole localities.
  test.each([
    ['add', addAreaLocalities, 'addAreaLocalities'],
    ['remove', removeAreaLocalities, 'removeAreaLocalities'],
  ] as const)('%s localities sends the Area and the localities', async (_, fn, field) => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { [field]: { id: 'a1' } } }));
    await fn('a1', ['l1']);
    const { query, variables } = body();
    expect(variables).toEqual({ areaId: 'a1', localityIds: ['l1'] });
    expect(flat(query)).toContain('($areaId: String!, $localityIds: [String!]!)');
    expect(flat(query)).toContain(`${field}(areaId: $areaId, localityIds: $localityIds) { id }`);
  });
  test('an Area with no localities field reads none', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { id: 'a1', includes: { nuclei: [], others: 0 }, includedLocalities: null, includedCounties: null } } }));
    expect((await getAreaIncludes('North Side'))?.includes).toMatchObject({ localities: [], counties: [] });
  });

  // #631 (cluster-notebook #751): a cluster Area may include whole counties, by name.
  test.each([
    ['add', addAreaCounties, 'addAreaCounties'],
    ['remove', removeAreaCounties, 'removeAreaCounties'],
  ] as const)('%s counties sends the Area and the county names', async (_, fn, field) => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { [field]: { id: 'a1' } } }));
    await fn('a1', ['County C']);
    const { query, variables } = body();
    expect(variables).toEqual({ areaId: 'a1', counties: ['County C'] });
    expect(flat(query)).toContain('($areaId: String!, $counties: [String!]!)');
    expect(flat(query)).toContain(`${field}(areaId: $areaId, counties: $counties) { id }`);
  });
  test('no county candidates field reads none', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { includeCandidates: [], localityCandidates: [], countyCandidates: null } } }));
    expect((await getIncludeCandidates('North Side'))?.counties).toEqual([]);
  });
});
