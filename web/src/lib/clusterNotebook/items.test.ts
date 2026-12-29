import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { createItemDefinition, itemDefinitions, itemEntryChoices, itemEntryYears, restoreItemDefinition, retireItemDefinition, updateItemDefinition, type ItemDefinitionInput } from './items';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const SELECTION = 'id name kind options { key label srpTag } appliesToPlaces appliesToAges seeRoles editRoles srpTag srpVariants position retired retiredAt valueCount known { year program name session ageCategory } display';
const def = { id: 'd1', name: 'School', kind: 'VALUE', options: [], appliesToPlaces: [], appliesToAges: [], seeRoles: null, editRoles: null, srpTag: '#SCH=', srpVariants: [], position: 1, retired: false, retiredAt: null, valueCount: 0 };
const input: ItemDefinitionInput = { name: 'School', kind: 'VALUE', options: [], appliesToPlaces: [], appliesToAges: [], seeRoles: null, editRoles: null, srpTag: '#SCH=', srpVariants: [], position: 1 };
const sent = () => {
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  return { variables: body.variables, query: (body.query as string).replace(/\s+/g, ' ') };
};

describe('item definitions (stage 2a, cluster-notebook #177)', () => {
  test('lists a cluster\'s definitions', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { itemDefinitions: [def] } }));
    expect(await itemDefinitions('XX-001 Cluster A', true)).toEqual([def]);
    const { variables, query } = sent();
    expect(variables).toEqual({ clusterName: 'XX-001 Cluster A', includeRetired: true });
    expect(query).toContain(`itemDefinitions(clusterName: $clusterName, includeRetired: $includeRetired) { ${SELECTION} }`);
  });
  test('creates one in a cluster', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { createItemDefinition: def } }));
    expect(await createItemDefinition('XX-001 Cluster A', input)).toEqual(def);
    const { variables, query } = sent();
    expect(variables).toEqual({ clusterName: 'XX-001 Cluster A', input });
    expect(query).toContain(`createItemDefinition(clusterName: $clusterName, input: $input) { ${SELECTION} }`);
  });
  test('updates one with the whole definition', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { updateItemDefinition: def } }));
    expect(await updateItemDefinition('d1', input)).toEqual(def);
    const { variables, query } = sent();
    expect(variables).toEqual({ id: 'd1', input });
    expect(query).toContain(`updateItemDefinition(id: $id, input: $input) { ${SELECTION} }`);
  });
  test('retires and restores one', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { retireItemDefinition: { ...def, retired: true } } }));
    expect((await retireItemDefinition('d1')).retired).toBe(true);
    expect(sent().query).toContain(`retireItemDefinition(id: $id) { ${SELECTION} }`);
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { restoreItemDefinition: def } }));
    expect((await restoreItemDefinition('d1')).retired).toBe(false);
    expect(sent().query).toContain(`restoreItemDefinition(id: $id) { ${SELECTION} }`);
  });
});

describe('quick fill for entries by year (cluster-notebook #206)', () => {
  test('lists the years with entries', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { itemEntryYears: [2026, 2025] } }));
    expect(await itemEntryYears('d1')).toEqual([2026, 2025]);
    const { variables, query } = sent();
    expect(variables).toEqual({ definitionId: 'd1' });
    expect(query).toContain('itemEntryYears(definitionId: $definitionId)');
  });
  test('lists the combinations for a year', async () => {
    const choice = { program: 'p1', name: 'Oak', session: 2, people: 0 };
    mockFetch.mockResolvedValue(jsonResponse({ data: { itemEntryChoices: [choice] } }));
    expect(await itemEntryChoices('d1', 2026)).toEqual([choice]);
    const { variables, query } = sent();
    expect(variables).toEqual({ definitionId: 'd1', year: 2026 });
    expect(query).toContain('itemEntryChoices(definitionId: $definitionId, year: $year) { program name session people }');
  });
});
