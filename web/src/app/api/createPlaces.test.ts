import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get } from './routeTestSupport';
import * as route from './activities/create-places/route';

const birch = { owner: { nucleus: 'Birch Row' }, name: 'Birch Row', peopleNotInSrpAllowed: true };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getCreatePlaces).mockResolvedValue([birch]);
});

describe('/api/activities/create-places (#570)', () => {
  it('asks cluster-notebook about the nuclei and places named, and answers with those allowed', async () => {
    const res = await route.GET(get('activities/create-places', '?nucleus=Birch%20Row&nucleus=Cedar%2C%20Walk&place=loc1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ places: [birch] });
    expect(cn.getCreatePlaces).toHaveBeenCalledWith(['Birch Row', 'Cedar, Walk'], ['loc1']);
  });

  it('asks about at most 20 in all', async () => {
    const q = Array.from({ length: 15 }, (_, i) => `nucleus=n${i}&place=p${i}`).join('&');
    await route.GET(get('activities/create-places', `?${q}`));
    const [nuclei, places] = vi.mocked(cn.getCreatePlaces).mock.calls[0];
    expect(nuclei).toHaveLength(15);
    expect(places).toHaveLength(5);
  });

  it('needs sign-in', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await route.GET(get('activities/create-places', '?nucleus=Birch%20Row'))).status).toBe(401);
    expect(cn.getCreatePlaces).not.toHaveBeenCalled();
  });

  it('a cluster-notebook failure is an error, not a crash', async () => {
    vi.mocked(cn.getCreatePlaces).mockRejectedValue(new Error('boom'));
    expect((await route.GET(get('activities/create-places', '?place=loc1'))).status).toBe(502);
  });
});
