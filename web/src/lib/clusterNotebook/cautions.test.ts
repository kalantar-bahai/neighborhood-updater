import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { clearCaution, setCaution } from './cautions';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const sent = () => {
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  return { q: (body.query as string).replace(/\s+/g, ' '), vars: body.variables };
};

describe('cautions (stage 5)', () => {
  test('sets a caution and returns it', async () => {
    const caution = { warning: 'Call the CSO first', reason: null, setAt: '2026-12-02T15:00:00Z', canEdit: true };
    mockFetch.mockResolvedValue(jsonResponse({ data: { setCaution: caution } }));
    expect(await setCaution('p1', 'Call the CSO first', null)).toEqual(caution);
    const { q, vars } = sent();
    expect(vars).toEqual({ individualId: 'p1', warning: 'Call the CSO first', reason: null });
    expect(q).toContain('setCaution(individualId: $individualId, warning: $warning, reason: $reason) { warning reason setAt canEdit }');
  });
  test('clears a caution', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { clearCaution: true } }));
    expect(await clearCaution('p1')).toBe(true);
    const { q, vars } = sent();
    expect(vars).toEqual({ individualId: 'p1' });
    expect(q).toContain('clearCaution(individualId: $individualId)');
  });
});
