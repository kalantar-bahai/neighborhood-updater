import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { getAccessRoles, getPersonAccess, setInvitationDeferred } from './access';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const norm = (c: number) => {
  const body = JSON.parse(mockFetch.mock.calls[c][1].body as string);
  return { vars: body.variables, q: (body.query as string).replace(/\s+/g, ' ') };
};

// cn #810 (proposed 2026-12-31; na #673, Q314).
describe('access client', () => {
  test('getAccessRoles: the role keys that grant access', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { accessRoles: ['accompanier', 'ATC'] } }));
    expect(await getAccessRoles()).toEqual(['accompanier', 'ATC']);
    expect(norm(0).q).toContain('accessRoles');
  });

  test('getPersonAccess: the person in a cluster; null when the caller may not read it', async () => {
    const a = {
      hasAccount: false, accessRemovedAt: null, invitationState: 'DEFERRED', invitationExpiresAt: null, invitationId: null,
      deferral: { deferredAt: '2026-12-31T10:00:00Z', deferredBy: { id: 'P1', firstName: 'Ada', familyName: 'Example', middleNames: null, nickname: null } }, canInvite: true, canDefer: true,
    };
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { personAccess: a } }));
    expect(await getPersonAccess('I1', 'XX-100')).toEqual(a);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ individualId: 'I1', clusterName: 'XX-100' });
    expect(q).toContain('personAccess(individualId: $individualId, clusterName: $clusterName) { hasAccount accessRemovedAt invitationState invitationExpiresAt invitationId deferral { deferredAt deferredBy { id firstName familyName middleNames nickname } } canInvite canDefer }');
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { personAccess: null } }));
    expect(await getPersonAccess('I1', 'XX-100')).toBeNull();
  });

  test('setInvitationDeferred: sets or clears the mark', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { setInvitationDeferred: { deferredAt: '2026-12-31T10:00:00Z', deferredBy: { id: 'P1', firstName: 'Ada', familyName: 'Example', middleNames: null, nickname: null } } } }));
    expect(await setInvitationDeferred('I1', 'XX-100', true)).toEqual({ deferredAt: '2026-12-31T10:00:00Z', deferredBy: { id: 'P1', firstName: 'Ada', familyName: 'Example', middleNames: null, nickname: null } });
    const { vars, q } = norm(0);
    expect(vars).toEqual({ individualId: 'I1', clusterName: 'XX-100', deferred: true });
    expect(q).toContain('setInvitationDeferred(individualId: $individualId, clusterName: $clusterName, deferred: $deferred) { deferredAt deferredBy { id firstName familyName middleNames nickname } }');
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { setInvitationDeferred: null } }));
    expect(await setInvitationDeferred('I1', 'XX-100', false)).toBeNull();
  });
});
