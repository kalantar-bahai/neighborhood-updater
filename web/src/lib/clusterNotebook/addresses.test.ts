import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { addressAliases, mergeAddressNames, recordLocation, searchAddresses, unmergeAddressNames } from './addresses';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

describe('searchAddresses (#203)', () => {
  test('sends the cluster, the text and the limit, and returns the hits as given', async () => {
    const hits = [
      { address: '12 Example Lane', nucleus: { id: 'n1', name: 'Maple Court' }, placeName: 'Maple Court', peopleCount: 3 },
      { address: '14 Example Lane', nucleus: null, placeName: 'Locality B', peopleCount: 1 },
    ];
    mockFetch.mockResolvedValue(jsonResponse({ data: { addressSearch: hits } }));
    expect(await searchAddresses('XX-001 Cluster A', 'example lane', 20)).toEqual(hits);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ clusterName: 'XX-001 Cluster A', search: 'example lane', limit: 20 });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('addressSearch(clusterName: $clusterName, search: $search, limit: $limit) { address nucleus { id name } placeName peopleCount }');
  });
});

const sent = () => {
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  return { q: (body.query as string).replace(/\s+/g, ' '), vars: body.variables };
};

describe('address merges and locations (stage 4b, cluster-notebook #183)', () => {
  test('lists a cluster\'s merges', async () => {
    const aliases = [{ kind: 'STREET', aliasName: 'Elmwood St', aliasKey: 'elmwood st', name: 'Elm Street', key: 'elm st' }];
    mockFetch.mockResolvedValue(jsonResponse({ data: { addressAliases: aliases } }));
    expect(await addressAliases('XX-001 Cluster A')).toEqual(aliases);
    const { q, vars } = sent();
    expect(vars).toEqual({ clusterName: 'XX-001 Cluster A' });
    expect(q).toContain('addressAliases(clusterName: $clusterName) { kind aliasName aliasKey name key }');
  });
  test('merges one name into another, as typed', async () => {
    const alias = { kind: 'BUILDING', aliasName: 'Elm Apts', aliasKey: 'elm apartments', name: 'Elm Towers', key: 'elm towers' };
    mockFetch.mockResolvedValue(jsonResponse({ data: { mergeAddressNames: alias } }));
    expect(await mergeAddressNames('XX-001 Cluster A', 'BUILDING', 'Elm Apts', 'Elm Towers')).toEqual(alias);
    const { q, vars } = sent();
    expect(vars).toEqual({ clusterName: 'XX-001 Cluster A', kind: 'BUILDING', alias: 'Elm Apts', name: 'Elm Towers' });
    expect(q).toContain('mergeAddressNames(clusterName: $clusterName, kind: $kind, alias: $alias, name: $name) { kind aliasName aliasKey name key }');
  });
  test('undoes a merge', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { unmergeAddressNames: true } }));
    expect(await unmergeAddressNames('XX-001 Cluster A', 'STREET', 'Elmwood St')).toBe(true);
    const { q, vars } = sent();
    expect(vars).toEqual({ clusterName: 'XX-001 Cluster A', kind: 'STREET', alias: 'Elmwood St' });
    expect(q).toContain('unmergeAddressNames(clusterName: $clusterName, kind: $kind, alias: $alias)');
  });
  test('records where a person\'s address is', async () => {
    const loc = { lat: 35.9, lng: -79.05, accuracy: 12, recordedAt: '2026-12-02T15:00:00Z' };
    mockFetch.mockResolvedValue(jsonResponse({ data: { recordLocation: loc } }));
    expect(await recordLocation('p1', 35.9, -79.05, 12)).toEqual(loc);
    const { q, vars } = sent();
    expect(vars).toEqual({ individualId: 'p1', lat: 35.9, lng: -79.05, accuracy: 12 });
    expect(q).toContain('recordLocation(individualId: $individualId, lat: $lat, lng: $lng, accuracy: $accuracy) { lat lng accuracy recordedAt }');
  });
});
