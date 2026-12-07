import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError, ClusterNotebookForbiddenError } from '@/lib/clusterNotebook';
import { get } from '../routeTestSupport';
import * as merge from './merge/route';
import * as clusters from './clusters/route';

const signedIn = () => vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);

beforeEach(() => {
  vi.resetAllMocks();
  signedIn();
  vi.mocked(cn.canMergePeople).mockResolvedValue(true);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ id: 'c1', name: 'North' }, { id: 'c2', name: 'South' }]);
});

describe('admin merge (Q134)', () => {
  it('signed out: 401 without asking the backend', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await merge.GET(get('admin/merge', '?keep=k&remove=r'))).status).toBe(401);
    expect(cn.canMergePeople).not.toHaveBeenCalled();
    expect(cn.getMergePreview).not.toHaveBeenCalled();
  });

  it('not an Administrator: 403 and no preview', async () => {
    vi.mocked(cn.canMergePeople).mockResolvedValue(false);
    const res = await merge.GET(get('admin/merge', '?keep=k&remove=r'));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('Only an Administrator can merge people.');
    expect(cn.getMergePreview).not.toHaveBeenCalled();
  });

  it('with no people named, gives the clusters to search in', async () => {
    const res = await merge.GET(get('admin/merge'));
    expect(await res.json()).toEqual({ clusters: [{ id: 'c1', name: 'North' }, { id: 'c2', name: 'South' }] });
    expect(cn.getMergePreview).not.toHaveBeenCalled();
  });

  it('with only one person named: 400', async () => {
    const res = await merge.GET(get('admin/merge', '?keep=k'));
    expect(res.status).toBe(400);
    expect(cn.getMergePreview).not.toHaveBeenCalled();
  });

  it('gives the preview for the person kept and the person removed', async () => {
    vi.mocked(cn.getMergePreview).mockResolvedValue({ token: 't' } as never);
    const res = await merge.GET(get('admin/merge', '?keep=k&remove=r'));
    expect(await res.json()).toEqual({ preview: { token: 't' } });
    expect(cn.getMergePreview).toHaveBeenCalledWith('k', 'r');
  });

  it("cluster-notebook's FORBIDDEN gets the same words", async () => {
    vi.mocked(cn.getMergePreview).mockRejectedValue(new ClusterNotebookForbiddenError('Not authenticated.'));
    const res = await merge.GET(get('admin/merge', '?keep=k&remove=r'));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('Only an Administrator can merge people.');
  });

  it('NOT_FOUND says one of them is gone', async () => {
    vi.mocked(cn.getMergePreview).mockRejectedValue(new ClusterNotebookCodedError('x', 'NOT_FOUND', 'x'));
    const res = await merge.GET(get('admin/merge', '?keep=k&remove=r'));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("One of these people wasn't found. Search again.");
  });
});

describe('admin clusters says whether the caller may merge people', () => {
  it('true for an Administrator', async () => {
    expect((await (await clusters.GET()).json()).canMergePeople).toBe(true);
  });

  it('false when the check fails, without breaking the page', async () => {
    vi.mocked(cn.canMergePeople).mockRejectedValue(new Error('down'));
    const res = await clusters.GET();
    expect(res.status).toBe(200);
    expect((await res.json()).canMergePeople).toBe(false);
  });
});
