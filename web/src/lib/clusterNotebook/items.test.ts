import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { createItemDefinition, itemDefinitions, restoreItemDefinition, retireItemDefinition, updateItemDefinition, type ItemDefinitionInput } from './items';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const SELECTION = 'id name kind options { key label srpTag } appliesToPlaces appliesToAges seeRoles editRoles srpTag srpVariants position retired retiredAt valueCount';
const def = { id: 'd1', name: 'School', kind: 'VALUE', options: [], appliesToPlaces: [], appliesToAges: [], seeRoles: null, editRoles: null, srpTag: '#SCH=', srpVariants: [], position: 1, retired: false, retiredAt: null, valueCount: 0 };
const input: ItemDefinitionInput = { name: 'School', kind: 'VALUE', options: [], appliesToPlaces: [], appliesToAges: [], seeRoles: null, editRoles: null, srpTag: '#SCH=', srpVariants: [], position: 1 };
const sent = () => {
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  return { variables: body.variables, query: (body.query as string).replace(/\s+/g, ' ') };
};

describe('item definitions (stage 2a, cluster-notebook #177)', () => {
  test('lists a cluster\'s definitions', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { itemDefinitions: [def] } }));
    expect(await itemDefinitions('NC-215 Triangle', true)).toEqual([def]);
    const { variables, query } = sent();
    expect(variables).toEqual({ clusterName: 'NC-215 Triangle', includeRetired: true });
    expect(query).toContain(`itemDefinitions(clusterName: $clusterName, includeRetired: $includeRetired) { ${SELECTION} }`);
  });
  test('creates one in a cluster', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { createItemDefinition: def } }));
    expect(await createItemDefinition('NC-215 Triangle', input)).toEqual(def);
    const { variables, query } = sent();
    expect(variables).toEqual({ clusterName: 'NC-215 Triangle', input });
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
