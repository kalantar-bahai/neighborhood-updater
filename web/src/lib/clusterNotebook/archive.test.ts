import { describe, test, expect, vi, beforeEach } from 'vitest';
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { archivePerson, archivingInSrpOn, unarchivePerson } from './archive';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const norm = (c: number) => {
  const body = JSON.parse(mockFetch.mock.calls[c][1].body as string);
  return { vars: body.variables, q: (body.query as string).replace(/\s+/g, ' ') };
};

const DONE = { id: 'A1', individualId: 'I1', action: 'ARCHIVE', status: 'DONE', code: null, message: null,
  requestedAt: '2026-12-08T10:00:00Z', finishedAt: '2026-12-08T10:00:00Z', requestedBy: null, steps: [] };

describe('archive client', () => {
  test('archivePerson sends the person and selects the whole request', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { archivePerson: DONE } }));
    expect(await archivePerson('I1')).toEqual(DONE);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ individualId: 'I1' });
    expect(q).toContain('archivePerson(individualId: $individualId)');
    expect(q).toContain('id individualId action status code message requestedAt finishedAt requestedBy {');
    expect(q).toContain('steps { kind done error }');
  });

  test('unarchivePerson', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { unarchivePerson: { ...DONE, action: 'UNARCHIVE' } } }));
    expect((await unarchivePerson('I1')).action).toBe('UNARCHIVE');
    const { vars, q } = norm(0);
    expect(vars).toEqual({ individualId: 'I1' });
    expect(q).toContain('unarchivePerson(individualId: $individualId)');
  });

  test('a refusal comes back as a coded error', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: null, errors: [{ message: 'no', extensions: { code: 'CONTACT_MUST_STAY' } }] }));
    await expect(archivePerson('I1')).rejects.toMatchObject({ code: 'CONTACT_MUST_STAY' });
  });
});

describe('archivingInSrpOn', () => {
  test('asks whether archiving in SRP is switched on (cluster-notebook #412)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { archivingInSrpOn: true } }));
    expect(await archivingInSrpOn()).toBe(true);
    expect(norm(0).q).toContain('archivingInSrpOn');
  });
});
