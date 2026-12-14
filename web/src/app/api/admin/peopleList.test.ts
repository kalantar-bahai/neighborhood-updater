import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get } from '../routeTestSupport';
import { GET } from './people-list/route';

const page = { people: [], total: 0, next: null, hiddenByFilters: 0, roleKeys: [] };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ name: 'Testville' }] as never);
  vi.mocked(cn.adminPeopleList).mockResolvedValue(page as never);
});

// Admin → Roles list (owner 2026-12-12).
describe('admin people-list GET', () => {
  it('passes the filters and the page', async () => {
    const res = await GET(get('admin/people-list', '?cluster=Testville&search=ana&role=contact&placeId=L1&after=c2'));
    expect(await res.json()).toEqual(page);
    expect(cn.adminPeopleList).toHaveBeenCalledWith('Testville', { search: 'ana', role: 'contact', placeId: 'L1', after: 'c2' });
  });
  it('a limit, at most 200', async () => {
    await GET(get('admin/people-list', '?cluster=Testville&limit=60'));
    expect(cn.adminPeopleList).toHaveBeenCalledWith('Testville', { limit: 60 });
    await GET(get('admin/people-list', '?cluster=Testville&limit=999'));
    expect(cn.adminPeopleList).toHaveBeenLastCalledWith('Testville', { limit: 200 });
  });
  it('No role', async () => {
    await GET(get('admin/people-list', '?cluster=Testville&noRole=1'));
    expect(cn.adminPeopleList).toHaveBeenCalledWith('Testville', { noRole: true });
  });
  it('involved and the account state (Admin → Roles); an unknown state is left out', async () => {
    await GET(get('admin/people-list', '?cluster=Testville&involved=1&accountState=NO_ACCOUNT'));
    expect(cn.adminPeopleList).toHaveBeenCalledWith('Testville', { involved: true, accountState: 'NO_ACCOUNT' });
    await GET(get('admin/people-list', '?cluster=Testville&accountState=BOGUS'));
    expect(cn.adminPeopleList).toHaveBeenLastCalledWith('Testville', {});
  });
});
