import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookForbiddenError } from '@/lib/clusterNotebook';
import { get } from './routeTestSupport';
import * as items from './study-items/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
});

// The grades, texts and books of a kind, for the chips' short codes (#688): the same for every place.
describe('study-items', () => {
  it("GET gives the kind's items", async () => {
    vi.mocked(cn.getStudyItems).mockResolvedValue([{ name: 'Wellspring of Joy', shortName: 'WJ', title: null, sequence: 3 }]);
    const res = await items.GET(get('study-items', '?type=jyg'));
    expect(await res.json()).toEqual({ studyItems: [{ name: 'Wellspring of Joy', shortName: 'WJ', title: null, sequence: 3 }] });
    expect(cn.getStudyItems).toHaveBeenCalledWith('jyg');
  });
  it('an unknown kind is a 400, asking nothing', async () => {
    expect((await items.GET(get('study-items', '?type=xx'))).status).toBe(400);
    expect(cn.getStudyItems).not.toHaveBeenCalled();
  });
  it('signed out is a 401', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await items.GET(get('study-items', '?type=jyg'))).status).toBe(401);
    expect(cn.getStudyItems).not.toHaveBeenCalled();
  });
  it('FORBIDDEN is a 403', async () => {
    vi.mocked(cn.getStudyItems).mockRejectedValue(new ClusterNotebookForbiddenError('no'));
    expect((await items.GET(get('study-items', '?type=jyg'))).status).toBe(403);
  });
});
