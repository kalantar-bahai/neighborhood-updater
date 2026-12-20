import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError, ClusterNotebookForbiddenError } from '@/lib/clusterNotebook';
import { send } from './routeTestSupport';
import * as route from './place/assembly/route';

const signIn = (userId: string | null) => vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
const post = (body: object) => route.POST(send('place/assembly', 'POST', body));
const REMOVE = { id: 'p1', action: 'remove', individualId: 'i1' };

beforeEach(() => { vi.clearAllMocks(); signIn('u1'); });

describe("changing a place's Assembly (#496)", () => {
  it('answers with the Assembly as it now is, or null for someone who took themselves off', async () => {
    const assembly = { email: null, phone: null, canEdit: true, members: [] };
    vi.mocked(cn.changeAssembly).mockResolvedValueOnce(assembly).mockResolvedValueOnce(null);
    expect(await (await post(REMOVE)).json()).toEqual({ assembly });
    expect(cn.changeAssembly).toHaveBeenCalledWith(REMOVE);
    const own = await post(REMOVE);
    expect([own.status, await own.json()]).toEqual([200, { assembly: null }]);
  });

  it('sends nothing when signed out or when the change makes no sense', async () => {
    expect((await post({ id: 'p1', action: 'member', individualId: 'i1' })).status).toBe(400);
    signIn(null);
    expect((await post(REMOVE)).status).toBe(401);
    expect(cn.changeAssembly).not.toHaveBeenCalled();
  });

  it('says why a change was refused', async () => {
    vi.mocked(cn.changeAssembly).mockRejectedValueOnce(new ClusterNotebookCodedError('x', 'OFFICE_TAKEN', 'raw')).mockRejectedValueOnce(new ClusterNotebookForbiddenError('x'));
    const taken = await post(REMOVE);
    expect([taken.status, (await taken.json()).error]).toEqual([409, 'Someone else holds that office now. Reload to see who.']);
    expect((await post(REMOVE)).status).toBe(403);
  });
});
