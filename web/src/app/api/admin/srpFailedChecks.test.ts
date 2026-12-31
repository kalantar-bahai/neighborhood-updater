import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookForbiddenError } from '@/lib/clusterNotebook';
import { get } from '../routeTestSupport';
import * as failed from './srp-failed-checks/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ id: 'c1', name: 'North' }]);
});

describe('admin srp-failed-checks (#684, Q310)', () => {
  it("GET lists the cluster's people whose latest SRP check failed", async () => {
    vi.mocked(cn.getSrpFailedChecks).mockResolvedValue([{ failedAt: '2026-12-31T10:00:00Z' }] as never);
    const res = await failed.GET(get('admin/srp-failed-checks', '?cluster=North'));
    expect(await res.json()).toEqual({ people: [{ failedAt: '2026-12-31T10:00:00Z' }] });
    expect(cn.getSrpFailedChecks).toHaveBeenCalledWith('North');
  });

  it("cluster-notebook's FORBIDDEN is a 403", async () => {
    vi.mocked(cn.getSrpFailedChecks).mockRejectedValue(new ClusterNotebookForbiddenError('Not authenticated.'));
    expect((await failed.GET(get('admin/srp-failed-checks', '?cluster=North'))).status).toBe(403);
  });

  it('signed out: 401, nothing asked', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await failed.GET(get('admin/srp-failed-checks', '?cluster=North'))).status).toBe(401);
    expect(cn.getSrpFailedChecks).not.toHaveBeenCalled();
  });
});
