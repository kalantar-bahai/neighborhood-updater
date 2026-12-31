import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookForbiddenError } from '@/lib/clusterNotebook';
import { get } from '../routeTestSupport';
import * as warnings from './srp-data-warnings/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ id: 'c1', name: 'North' }]);
});

describe('admin srp-data-warnings (#684 list 2, Q310)', () => {
  it("GET lists the cluster's SRP data to check", async () => {
    vi.mocked(cn.getSrpDataWarnings).mockResolvedValue([{ code: 'book_dated_not_completed' }] as never);
    const res = await warnings.GET(get('admin/srp-data-warnings', '?cluster=North'));
    expect(await res.json()).toEqual({ warnings: [{ code: 'book_dated_not_completed' }] });
    expect(cn.getSrpDataWarnings).toHaveBeenCalledWith('North');
  });
  it('FORBIDDEN is a 403', async () => {
    vi.mocked(cn.getSrpDataWarnings).mockRejectedValue(new ClusterNotebookForbiddenError('no'));
    expect((await warnings.GET(get('admin/srp-data-warnings', '?cluster=North'))).status).toBe(403);
  });
  it('signed out is a 401, asking nothing', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await warnings.GET(get('admin/srp-data-warnings', '?cluster=North'))).status).toBe(401);
    expect(cn.getSrpDataWarnings).not.toHaveBeenCalled();
  });
});
