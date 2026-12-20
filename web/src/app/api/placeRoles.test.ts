import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get, send } from './routeTestSupport';
import { DELETE, GET, POST } from './place/roles/route';
import { GET as PEOPLE } from './individuals/route';

const signIn = (userId: string | null) => vi.mocked(auth).mockResolvedValue({ userId } as never);
const can = (at: Record<string, string[]>) => vi.mocked(cn.getAssignableRolesAt).mockImplementation(async id => (at[id] ?? []).map(role => ({ role })) as never);
const ADD = { id: 'l1', at: 'c1', role: 'abm', individualId: 'i1' };

beforeEach(() => { vi.resetAllMocks(); signIn('u1'); });

describe("a place's ABM and ABM Assistant (#496)", () => {
  it('an ABM is given at the cluster only, an assistant at the place itself', async () => {
    const roles = async () => (await (await GET(get('place/roles', '?id=l1&cluster=c1'))).json()).roles;
    can({ c1: ['ABM', 'abm-assistant', 'cso'], l1: ['abm-assistant'] });
    expect(await roles()).toEqual(['abm', 'abm-assistant']);
    can({ c1: ['abm-assistant'], l1: ['ABM'] });
    expect(await roles()).toEqual([]);
  });

  it('gives and ends a role, answering with the place as it now is', async () => {
    vi.mocked(cn.getPlace).mockResolvedValue({ id: 'l1' } as never);
    expect(await (await POST(send('place/roles', 'POST', ADD))).json()).toEqual({ place: { id: 'l1' } });
    expect(cn.grantRole).toHaveBeenCalledWith('i1', 'ABM', 'c1');
    expect(await (await DELETE(send('place/roles', 'DELETE', { id: 'l1', roleId: 'r1' }))).json()).toEqual({ place: { id: 'l1' } });
    expect(cn.endRole).toHaveBeenCalledWith('r1');
  });

  it('gives no other role, and nothing when signed out or refused', async () => {
    expect((await POST(send('place/roles', 'POST', { ...ADD, role: 'administrator' }))).status).toBe(400);
    expect((await DELETE(send('place/roles', 'DELETE', { id: 'l1' }))).status).toBe(400);
    signIn(null);
    expect((await POST(send('place/roles', 'POST', ADD))).status).toBe(401);
    expect(cn.grantRole).not.toHaveBeenCalled();
    signIn('u1');
    vi.mocked(cn.grantRole).mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    expect((await POST(send('place/roles', 'POST', ADD))).status).toBe(403);
  });
});

it('people are found among those of a place, by its id', async () => {
  vi.mocked(cn.getPlaceList).mockResolvedValue({ total: 60, rows: [{ id: 'i1', name: 'Ana Example', nucleus: 'Alpha', ageCategory: 'ADULT', inSrp: true }] } as never);
  const res = await PEOPLE(get('individuals', '?place=c1&search=ana'));
  expect(await res.json()).toEqual({ individuals: [{ id: 'i1', name: 'Ana Example', place: 'Alpha', homeNucleus: 'Alpha', ageCategory: 'ADULT', address: null, inSrp: true }], more: true });
  expect(vi.mocked(cn.getPlaceList).mock.calls[0][0]).toMatchObject({ id: 'c1', kind: 'people', search: 'ana', side: 'EVERYONE', registered: 'ALL' });
  vi.mocked(cn.getPlaceList).mockResolvedValue(null);
  expect((await PEOPLE(get('individuals', '?place=c1'))).status).toBe(404);
});
