import { test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })) }));

import { getPlace } from './places';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('fetch', mockFetch); });

test('asks for the place by id, and is null when there is none to open', async () => {
  mockFetch.mockResolvedValue(jsonResponse({ data: { place: null } }));
  expect(await getPlace('p1')).toBeNull();
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  expect(body.variables).toEqual({ id: 'p1' });
  expect(body.query).toContain('place(id: $id)');
});
