import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError, ClusterNotebookForbiddenError } from '@/lib/clusterNotebook';
import { send } from './routeTestSupport';
import * as archive from './person-archive/route';

const signIn = (userId: string | null) => vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);

beforeEach(() => {
  vi.clearAllMocks();
  signIn('u1');
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ id: 'c1', name: 'North' }]);
});

const DONE = { id: 'a1', individualId: 'i1', action: 'ARCHIVE', status: 'DONE' };

describe('person-archive (Q172)', () => {
  it('POST archives the person; cluster-notebook checks the permission', async () => {
    vi.mocked(cn.archivePerson).mockResolvedValue(DONE as never);
    const res = await archive.POST(send('person-archive', 'POST', { individualId: 'i1', name: 'Ana Lima' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ archive: DONE });
    expect(cn.archivePerson).toHaveBeenCalledWith('i1');
    expect(cn.getAdminClusters).not.toHaveBeenCalled();
  });

  it('DELETE unarchives the person', async () => {
    vi.mocked(cn.unarchivePerson).mockResolvedValue({ ...DONE, action: 'UNARCHIVE' } as never);
    const res = await archive.DELETE(send('person-archive', 'DELETE', { individualId: 'i1' }));
    expect(res.status).toBe(200);
    expect(cn.unarchivePerson).toHaveBeenCalledWith('i1');
  });

  it('401 when signed out, without calling cluster-notebook', async () => {
    signIn(null);
    const res = await archive.POST(send('person-archive', 'POST', { individualId: 'i1' }));
    expect(res.status).toBe(401);
    expect(cn.archivePerson).not.toHaveBeenCalled();
  });

  it('400 without a person', async () => {
    const res = await archive.POST(send('person-archive', 'POST', { name: 'Ana Lima' }));
    expect(res.status).toBe(400);
    expect(cn.archivePerson).not.toHaveBeenCalled();
  });

  it('a refusal is worded with the name sent', async () => {
    vi.mocked(cn.archivePerson).mockRejectedValue(new ClusterNotebookCodedError('x', 'CONTACT_MUST_STAY', 'raw'));
    const res = await archive.POST(send('person-archive', 'POST', { individualId: 'i1', name: 'Ana Lima' }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Ana Lima is their family's contact. Make someone else the contact first.", code: 'CONTACT_MUST_STAY' });
  });

  it('a refusal without a name says "This person"', async () => {
    vi.mocked(cn.archivePerson).mockRejectedValue(new ClusterNotebookCodedError('x', 'IN_SRP_NOT_YET', 'raw'));
    const res = await archive.POST(send('person-archive', 'POST', { individualId: 'i1' }));
    expect((await res.json()).error).toBe('This person is in SRP. Archiving people SRP has comes later.');
  });

  it('FORBIDDEN says who may archive', async () => {
    vi.mocked(cn.unarchivePerson).mockRejectedValue(new ClusterNotebookForbiddenError('Not authenticated.'));
    const res = await archive.DELETE(send('person-archive', 'DELETE', { individualId: 'i1' }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("You don't have permission to archive or unarchive this person. Only an Administrator or CSO of their cluster can, and a CSO only someone whose roles they could end.");
  });

  it('POST with a new contact sets it first, then archives', async () => {
    vi.mocked(cn.setHouseholdContact).mockResolvedValue({ id: 'h1' } as never);
    vi.mocked(cn.archivePerson).mockResolvedValue(DONE as never);
    const res = await archive.POST(send('person-archive', 'POST', { individualId: 'i1', name: 'Ana Lima', newContact: { householdId: 'h1', individualId: 'i2' } }));
    expect(res.status).toBe(200);
    expect(cn.setHouseholdContact).toHaveBeenCalledWith('h1', 'i2');
    expect(vi.mocked(cn.setHouseholdContact).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(cn.archivePerson).mock.invocationCallOrder[0]);
  });

  it('a refused new contact stops before archiving', async () => {
    vi.mocked(cn.setHouseholdContact).mockRejectedValue(new ClusterNotebookCodedError('x', 'NOT_A_MEMBER', 'raw'));
    const res = await archive.POST(send('person-archive', 'POST', { individualId: 'i1', name: 'Ana Lima', newContact: { householdId: 'h1', individualId: 'i9' } }));
    expect(res.status).toBe(409);
    expect(cn.archivePerson).not.toHaveBeenCalled();
  });

  it('400 for a malformed new contact, without sending anything', async () => {
    const res = await archive.POST(send('person-archive', 'POST', { individualId: 'i1', newContact: { householdId: 'h1' } }));
    expect(res.status).toBe(400);
    expect(cn.setHouseholdContact).not.toHaveBeenCalled();
    expect(cn.archivePerson).not.toHaveBeenCalled();
  });
});
