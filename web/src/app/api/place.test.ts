import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get, send } from './routeTestSupport';
import { GET, PATCH } from './place/route';
import { GET as COUNTS } from './place/counts/route';
import { GET as LIST } from './place/list/route';

const getPlace = vi.mocked(cn.getPlace);
const signedInAs = (userId: string | null) => vi.mocked(auth).mockResolvedValue({ userId } as never);

beforeEach(() => { vi.resetAllMocks(); signedInAs('u1'); });

describe('GET /api/place', () => {
  it('needs a sign-in, and reads nothing without one', async () => {
    signedInAs(null);
    expect((await GET(get('place', '?id=p1'))).status).toBe(401);
    expect(getPlace).not.toHaveBeenCalled();
  });
  it('needs an id', async () => {
    expect((await GET(get('place', '?id=%20'))).status).toBe(400);
    expect(getPlace).not.toHaveBeenCalled();
  });
  it('gives the place', async () => {
    getPlace.mockResolvedValue({ id: 'p1' } as never);
    const res = await GET(get('place', '?id=p1'));
    expect([res.status, await res.json()]).toEqual([200, { place: { id: 'p1' } }]);
  });
  it('says only "not found" for a place that is gone or that the caller may not open', async () => {
    getPlace.mockResolvedValue(null);
    const res = await GET(get('place', '?id=p1'));
    expect([res.status, await res.json()]).toEqual([404, { error: 'Not found' }]);
  });
  it('turns refusals and failures into an answer', async () => {
    getPlace.mockRejectedValueOnce(new cn.ClusterNotebookForbiddenError('no'));
    expect((await GET(get('place', '?id=p1'))).status).toBe(403);
    getPlace.mockRejectedValueOnce(new Error('down'));
    expect((await GET(get('place', '?id=p1'))).status).toBe(502);
  });
});

describe('PATCH /api/place', () => {
  const updatePlace = vi.mocked(cn.updatePlace);
  const patch = (body: object) => PATCH(send('place', 'PATCH', body));
  it('sends only the field that was edited, and gives the place back', async () => {
    updatePlace.mockResolvedValue({ id: 'p1', population: 12 } as never);
    const res = await patch({ id: 'p1', population: 12 });
    expect([res.status, await res.json()]).toEqual([200, { place: { id: 'p1', population: 12 } }]);
    expect(updatePlace).toHaveBeenCalledWith('p1', { population: 12 });
  });
  it('sends nothing when signed out, or when there is nothing clear to change', async () => {
    for (const bad of [{ population: 1 }, { id: 'p1' }, { id: 'p1', population: '12' }, { id: 'p1', population: -1 }, { id: 'p1', households: 1.5 }, { id: 'p1', narrative: 3 }]) expect((await patch(bad)).status).toBe(400);
    signedInAs(null);
    expect((await patch({ id: 'p1', population: 12 })).status).toBe(401);
    expect(updatePlace).not.toHaveBeenCalled();
  });
  it('turns a refusal into an answer', async () => {
    updatePlace.mockRejectedValueOnce(new cn.ClusterNotebookForbiddenError('no'));
    expect((await patch({ id: 'p1', narrative: null })).status).toBe(403);
  });
});

describe('GET /api/place/counts', () => {
  const getPlaceCounts = vi.mocked(cn.getPlaceCounts);
  it('needs a sign-in and an id, and reads nothing without them', async () => {
    expect((await COUNTS(get('place/counts'))).status).toBe(400);
    signedInAs(null);
    expect((await COUNTS(get('place/counts', '?id=p1'))).status).toBe(401);
    expect(getPlaceCounts).not.toHaveBeenCalled();
  });
  it('gives the counts, or "not found"', async () => {
    const counts = { counts: [], feastAverage: 4.5, holyDayAverage: null };
    getPlaceCounts.mockResolvedValueOnce(counts);
    const res = await COUNTS(get('place/counts', '?id=p1'));
    expect([res.status, await res.json()]).toEqual([200, counts]);
    getPlaceCounts.mockResolvedValueOnce(null);
    expect((await COUNTS(get('place/counts', '?id=p1'))).status).toBe(404);
  });
  it('turns refusals and failures into an answer', async () => {
    getPlaceCounts.mockRejectedValueOnce(new cn.ClusterNotebookForbiddenError('no'));
    expect((await COUNTS(get('place/counts', '?id=p1'))).status).toBe(403);
    getPlaceCounts.mockRejectedValueOnce(new Error('down'));
    expect((await COUNTS(get('place/counts', '?id=p1'))).status).toBe(502);
  });
});

describe('GET /api/place/list', () => {
  const getPlaceList = vi.mocked(cn.getPlaceList);
  it('needs a sign-in, a place and a known list, and reads nothing without them', async () => {
    expect((await LIST(get('place/list', '?id=p1&kind=x'))).status).toBe(400);
    signedInAs(null);
    expect((await LIST(get('place/list', '?id=p1&kind=people'))).status).toBe(401);
    expect(getPlaceList).not.toHaveBeenCalled();
  });
  it('gives a page, "not found", or why it could not', async () => {
    getPlaceList.mockResolvedValueOnce({ total: 0, rows: [] });
    const res = await LIST(get('place/list', '?id=p1&kind=people&offset=50'));
    expect([res.status, await res.json()]).toEqual([200, { total: 0, rows: [] }]);
    expect(getPlaceList).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', kind: 'people', offset: 50 }));
    getPlaceList.mockResolvedValueOnce(null);
    expect((await LIST(get('place/list', '?id=p1&kind=people'))).status).toBe(404);
    getPlaceList.mockRejectedValueOnce(new cn.ClusterNotebookForbiddenError('no'));
    expect((await LIST(get('place/list', '?id=p1&kind=people'))).status).toBe(403);
    getPlaceList.mockRejectedValueOnce(new Error('down'));
    expect((await LIST(get('place/list', '?id=p1&kind=people'))).status).toBe(502);
  });
});
