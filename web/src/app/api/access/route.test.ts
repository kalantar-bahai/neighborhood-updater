import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError, ClusterNotebookForbiddenError } from '@/lib/clusterNotebook/request';
import { get, send } from '../routeTestSupport';
import { GET } from './route';
import { GET as ROLES } from './roles/route';
import { POST as DEFER } from './defer/route';

const signIn = (userId: string | null) => vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
beforeEach(() => { vi.resetAllMocks(); signIn('u1'); });

// #673 (Q314, cn #810): signed in is all the app checks; cluster-notebook decides who may read or defer.
describe('/api/access', () => {
  it('reads one person in a cluster; null when cn says the caller may not', async () => {
    vi.mocked(cn.getPersonAccess).mockResolvedValue({ hasAccount: false } as never);
    const res = await GET(get('access', '?individualId=I1&cluster=XX-100'));
    expect(await res.json()).toEqual({ access: { hasAccount: false } });
    expect(cn.getPersonAccess).toHaveBeenCalledWith('I1', 'XX-100');
    vi.mocked(cn.getPersonAccess).mockResolvedValue(null);
    expect(await (await GET(get('access', '?individualId=I1&cluster=XX-100'))).json()).toEqual({ access: null });
  });
  it('400 without a person or cluster; 401 signed out', async () => {
    expect((await GET(get('access', '?cluster=XX-100'))).status).toBe(400);
    signIn(null);
    expect((await GET(get('access', '?individualId=I1&cluster=XX-100'))).status).toBe(401);
    expect(cn.getPersonAccess).not.toHaveBeenCalled();
  });
  it('the roles that grant access', async () => {
    vi.mocked(cn.getAccessRoles).mockResolvedValue(['accompanier']);
    expect(await (await ROLES()).json()).toEqual({ roles: ['accompanier'] });
  });
  it('defers and clears; a coded refusal is worded', async () => {
    vi.mocked(cn.setInvitationDeferred).mockResolvedValue({ deferredAt: '2026-12-31T10:00:00Z', deferredBy: null });
    const res = await DEFER(send('access/defer', 'POST', { cluster: 'XX-100', individualId: 'I1', deferred: true }));
    expect(await res.json()).toEqual({ deferral: { deferredAt: '2026-12-31T10:00:00Z', deferredBy: null } });
    expect(cn.setInvitationDeferred).toHaveBeenCalledWith('I1', 'XX-100', true);
    vi.mocked(cn.setInvitationDeferred).mockResolvedValue(null);
    await DEFER(send('access/defer', 'POST', { cluster: 'XX-100', individualId: 'I1', deferred: false }));
    expect(cn.setInvitationDeferred).toHaveBeenLastCalledWith('I1', 'XX-100', false);
    expect((await DEFER(send('access/defer', 'POST', { cluster: 'XX-100', individualId: 'I1' }))).status).toBe(400);
    vi.mocked(cn.setInvitationDeferred).mockRejectedValue(new ClusterNotebookCodedError('m', 'INVITATION_PENDING', 'u'));
    expect((await DEFER(send('access/defer', 'POST', { cluster: 'XX-100', individualId: 'I1', deferred: true }))).status).toBe(409);
    vi.mocked(cn.setInvitationDeferred).mockRejectedValue(new ClusterNotebookForbiddenError('denied'));
    expect((await DEFER(send('access/defer', 'POST', { cluster: 'XX-100', individualId: 'I1', deferred: true }))).status).toBe(403);
  });
});
