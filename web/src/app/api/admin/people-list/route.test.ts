import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get } from '../../routeTestSupport';
import { GET } from './route';

const cluster = 'XX-100';
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ name: cluster }] as never);
  vi.mocked(cn.adminPeopleList).mockResolvedValue({ people: [], total: 0, next: null, hiddenByFilters: 0, roleKeys: [] });
});

// #673 (Q314, cn #810).
describe('/api/admin/people-list', () => {
  it('passes any role with access and the invitation state through', async () => {
    await GET(get('admin/people-list', `?cluster=${cluster}&involved=1&anyAccessRole=1&accountState=NO_ACCOUNT&invitationState=DEFERRED`));
    expect(cn.adminPeopleList).toHaveBeenCalledWith(cluster, { involved: true, anyAccessRole: true, accountState: 'NO_ACCOUNT', invitationState: 'DEFERRED' });
  });
  it('drops an unknown invitation state', async () => {
    await GET(get('admin/people-list', `?cluster=${cluster}&invitationState=MAYBE`));
    expect(cn.adminPeopleList).toHaveBeenCalledWith(cluster, {});
  });
});
