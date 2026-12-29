import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { getAddressBook, getNucleusGroup } from './group';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const sent = () => {
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  return { q: (body.query as string).replace(/\s+/g, ' '), vars: body.variables };
};

describe('getNucleusGroup', () => {
  test('sends the name and includeChildren as given, and always asks for the child count', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { group: { childCount: 1, nuclei: [] } } } }));
    expect(await getNucleusGroup('Maple Court', false, {})).toEqual({ childCount: 1, nuclei: [] });
    const { q, vars } = sent();
    expect(vars).toEqual({ name: 'Maple Court', includeChildren: false });
    expect(q).toContain('group(includeChildren: $includeChildren) { childCount nuclei { id name }');
    expect(q).not.toContain('people(');
    expect(q).not.toContain('households');
    expect(q).not.toContain('estimates');
  });

  test('asks for people (with hidden ones), households and counts only when wanted, each with its nucleus', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { group: { childCount: 1 } } } }));
    await getNucleusGroup('Maple Court', true, { people: true, households: true, counts: true });
    const { q, vars } = sent();
    expect(vars.includeChildren).toBe(true);
    expect(q).toContain('people(includeHidden: true) {');
    expect(q).toContain('nucleus { id name } }');
    expect(q).toContain('households { id size address');
    expect(q).toContain('activities { nucleiCounted');
    expect(q).toContain('byNucleus { nucleus { id name } devotionalGathering');
    expect(q).not.toContain('namedCounts');
    expect(q).toContain('estimates { totals { population households connectedPopulation');
    expect(q).toContain('byNucleus { nucleus { id name } figures {');
    // A whole locality's own population stands in for its nuclei (cluster-notebook #752).
    expect(q).toMatch(/byNucleus \{ nucleus \{ id name \} figures \{[^}]*\} populationCounted \}/);
    expect(q).toContain('byLocality { localityId name population }');
  });

  test("asks for the group's named counts when wanted (with or without children)", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { group: { childCount: 1, nuclei: [] } } } }));
    await getNucleusGroup('Maple Court', false, { named: true });
    const { q, vars } = sent();
    expect(vars.includeChildren).toBe(false);
    expect(q).toContain('namedCounts { inConversation');
    expect(q).not.toContain('estimates');
  });

  test('null when the nucleus is not found', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    expect(await getNucleusGroup('Nowhere', true, {})).toBeNull();
  });
});

describe('getAddressBook (stage 4a, cluster-notebook #181)', () => {
  test('reads the group\'s streets and buildings, with or without the children', async () => {
    const book = { streets: [{ name: 'Elm Street', key: 'elm st' }], buildings: [{ name: 'Elm Apartments', key: 'elm apartments' }] };
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { group: { addressBook: book } } } }));
    expect(await getAddressBook('Maple Court', true)).toEqual(book);
    const { q, vars } = sent();
    expect(vars).toEqual({ name: 'Maple Court', includeChildren: true });
    expect(q).toContain('group(includeChildren: $includeChildren) { addressBook { streets { name key } buildings { name key } } }');
  });
  test('is null for an unknown nucleus', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    expect(await getAddressBook('Nowhere', false)).toBeNull();
  });
});
