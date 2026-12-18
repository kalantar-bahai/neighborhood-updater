import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { cancelSendPersonToSrp, getAdminPersonSend, sendPersonToSrp, settleSendPersonToSrp } from './srpSend';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('fetch', mockFetch); });
const body = (c: number) => { const b = JSON.parse(mockFetch.mock.calls[c][1].body as string); return { vars: b.variables, q: (b.query as string).replace(/\s+/g, ' ') }; };

// cluster-notebook #478 (2026-12-14): Add to SRP.
describe('Add to SRP client', () => {
  test('adminPerson: who would go, the blockers, and the latest request; read for one person', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { adminPerson: null } }));
    expect(await getAdminPersonSend('p1')).toBeNull();
    const { vars, q } = body(0);
    expect(vars).toEqual({ individualId: 'p1' });
    expect(q).toContain('adminPerson(individualId: $individualId) {');
    expect(q).toContain('srpSendPeople {');
    expect(q).toContain('srpSendBlockers { code message person {');
    expect(q).toContain('srpSend { id status code message requestedAt requestedBy {');
    expect(q).toContain('people { individual {');
    expect(q).toContain('status atContact code message reason lookupsLeft settledBy {');
    expect(q).toContain('mismatchedFields');
  });
  test('send, cancel and settle (notCreated: true), each by the person', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { sendPersonToSrp: { id: 's1' }, cancelSendPersonToSrp: { id: 's1' }, settleSendPersonToSrp: { id: 's1' } } }));
    await sendPersonToSrp('p1'); await cancelSendPersonToSrp('p1'); await settleSendPersonToSrp('p1');
    expect(body(0).q).toContain('sendPersonToSrp(individualId: $individualId) {');
    expect(body(1).q).toContain('cancelSendPersonToSrp(individualId: $individualId) {');
    expect(body(2).q).toContain('settleSendPersonToSrp(individualId: $individualId, notCreated: $notCreated) {');
    expect(body(2).vars).toEqual({ individualId: 'p1', notCreated: true });
  });
});
