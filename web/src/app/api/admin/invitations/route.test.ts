import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookForbiddenError } from '@/lib/clusterNotebook/request';
import { get, send } from '../../routeTestSupport';
import { GET, PATCH, POST } from './route';

const cluster = 'XX-100';
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([]);
});

// #673 (Q314, cn #810): anyone who may give the role may invite; cluster-notebook decides. The cluster's whole list
// (GET) stays for Administrators.
describe('/api/admin/invitations', () => {
  it('a non-admin may invite, resend and cancel; cn decides', async () => {
    vi.mocked(cn.inviteIndividual).mockResolvedValue({ id: 'V1' } as never);
    const body = { cluster, individualId: 'I1', email: 'ana@example.org', role: 'accompanier', entityId: 'N1', expiresInDays: 30 };
    expect((await POST(send('admin/invitations', 'POST', body))).status).toBe(200);
    expect(cn.inviteIndividual).toHaveBeenCalledWith({ ...body, cluster: undefined, replaceExisting: false } as never);
    vi.mocked(cn.resendInvitation).mockResolvedValue({ id: 'V1' } as never);
    expect((await PATCH(send('admin/invitations', 'PATCH', { cluster, id: 'V1', action: 'resend' }))).status).toBe(200);
    expect(cn.getAdminClusters).not.toHaveBeenCalled();
  });
  it('a role at a nucleus named by its name: the route finds its id (the nucleus page has only the name)', async () => {
    vi.mocked(cn.getNucleusId).mockResolvedValue('N7');
    vi.mocked(cn.inviteIndividual).mockResolvedValue({ id: 'V1' } as never);
    await POST(send('admin/invitations', 'POST', { cluster, individualId: 'I1', email: 'ana@example.org', role: 'accompanier', nucleus: 'Maple Court', expiresInDays: 30 }));
    expect(cn.getNucleusId).toHaveBeenCalledWith('Maple Court');
    expect(cn.inviteIndividual).toHaveBeenCalledWith(expect.objectContaining({ role: 'accompanier', entityId: 'N7' }));
  });
  it("cn's refusal is a 403", async () => {
    vi.mocked(cn.inviteIndividual).mockRejectedValue(new ClusterNotebookForbiddenError('denied'));
    const res = await POST(send('admin/invitations', 'POST', { cluster, individualId: 'I1', email: 'ana@example.org', role: 'accompanier', entityId: 'N1' }));
    expect(res.status).toBe(403);
  });
  it('the whole list is still Administrators only', async () => {
    expect((await GET(get('admin/invitations', `?cluster=${cluster}`))).status).toBe(403);
    expect(cn.getInvitations).not.toHaveBeenCalled();
  });
  it('401 signed out', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await POST(send('admin/invitations', 'POST', { cluster }))).status).toBe(401);
  });
});
