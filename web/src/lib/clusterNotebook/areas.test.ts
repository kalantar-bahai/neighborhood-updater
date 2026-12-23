import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { addAreaIncludes, getAreaIncludes, getIncludeCandidates, removeAreaIncludes } from './areas';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const body = () => JSON.parse(mockFetch.mock.calls[0][1].body as string) as { query: string; variables: Record<string, unknown> };
const flat = (q: string) => q.replace(/\s+/g, ' ');
const birch = { id: 'n1', name: 'Birch Row - N', parentName: 'Birch Row', locality: 'Elmtown' };

// #550 (cluster-notebook #595): what an Area includes, what the caller may add, and changing it.
describe('area includes', () => {
  test('reads an Area by name: its id and includes, without the candidates', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { id: 'a1', includes: { nuclei: [birch], others: 2 } } } }));
    expect(await getAreaIncludes('North Side')).toEqual({ id: 'a1', includes: { nuclei: [birch], others: 2 } });
    const { query, variables } = body();
    expect(variables).toEqual({ name: 'North Side' });
    expect(flat(query)).toContain('nucleus(name: $name) { id includes { nuclei { id name parentName locality } others } }');
    expect(query).not.toContain('includeCandidates');
  });

  // A failing candidate search must not hide what the Area includes, so it is its own request.
  test('reads the candidates on their own', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { includeCandidates: [birch] } } }));
    expect(await getIncludeCandidates('North Side')).toEqual([birch]);
    const { query, variables } = body();
    expect(variables).toEqual({ name: 'North Side' });
    expect(flat(query)).toContain('nucleus(name: $name) { includeCandidates { id name parentName locality } }');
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
});
