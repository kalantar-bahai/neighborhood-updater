import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookForbiddenError } from '@/lib/clusterNotebook';
import { NextRequest } from 'next/server';
import { GET } from './place/boundaries/route';

const signIn = (userId: string | null) => vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
const get = (query = '?id=p1') => GET(new NextRequest(`http://localhost/api/place/boundaries${query}`));

beforeEach(() => { vi.clearAllMocks(); signIn('u1'); });

describe("a place's shapes (#497)", () => {
  it('answers with them as given', async () => {
    vi.mocked(cn.getPlaceBoundaries).mockResolvedValueOnce({ boundaries: [], outlines: [] });
    expect(await (await get()).json()).toEqual({ boundaries: [], outlines: [] });
    expect(cn.getPlaceBoundaries).toHaveBeenCalledWith('p1');
  });
  it('asks for nothing when signed out or without an id', async () => {
    expect((await get('')).status).toBe(400);
    signIn(null);
    expect((await get()).status).toBe(401);
    expect(cn.getPlaceBoundaries).not.toHaveBeenCalled();
  });
  it('404 for a place the caller may not open, 403 for a refusal', async () => {
    vi.mocked(cn.getPlaceBoundaries).mockResolvedValueOnce(null).mockRejectedValueOnce(new ClusterNotebookForbiddenError('x'));
    expect((await get()).status).toBe(404);
    expect((await get()).status).toBe(403);
  });
});
