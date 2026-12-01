import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { searchAddresses } from './addresses';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

describe('searchAddresses (#203)', () => {
  test('sends the cluster, the text and the limit, and returns the hits as given', async () => {
    const hits = [
      { address: '12 Example Lane', nucleus: { id: 'n1', name: 'Maple Court' }, placeName: 'Maple Court', peopleCount: 3 },
      { address: '14 Example Lane', nucleus: null, placeName: 'Chapel Hill', peopleCount: 1 },
    ];
    mockFetch.mockResolvedValue(jsonResponse({ data: { addressSearch: hits } }));
    expect(await searchAddresses('NC-215 Triangle', 'example lane', 20)).toEqual(hits);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ clusterName: 'NC-215 Triangle', search: 'example lane', limit: 20 });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('addressSearch(clusterName: $clusterName, search: $search, limit: $limit) { address nucleus { id name } placeName peopleCount }');
  });
});
