import { test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })) }));

import { getPlace, getPlaceCounts } from './places';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('fetch', mockFetch); });

test('asks for the place by id, and is null when there is none to open', async () => {
  mockFetch.mockResolvedValue(jsonResponse({ data: { place: null } }));
  expect(await getPlace('p1')).toBeNull();
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  expect(body.variables).toEqual({ id: 'p1' });
  expect(body.query).toContain('place(id: $id)');
});

test('asks for all the counts at once, and is null when there is no place to open', async () => {
  mockFetch.mockResolvedValueOnce(jsonResponse({ data: { place: { counts: [{ side: 'EVERYONE' }] } } }));
  expect(await getPlaceCounts('p1')).toEqual([{ side: 'EVERYONE' }]);
  expect(JSON.parse(mockFetch.mock.calls[0][1].body as string).query).toContain('counts { side registered');
  mockFetch.mockResolvedValueOnce(jsonResponse({ data: { place: null } }));
  expect(await getPlaceCounts('p1')).toBeNull();
});
