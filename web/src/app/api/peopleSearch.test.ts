import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get } from './routeTestSupport';
import { GET } from './people-search/route';
import { GET as getDetails } from './person-details/route';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);
});

describe('people-search GET (#220)', () => {
  it('signed out: 401, nothing asked', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await GET(get('people-search', '?search=ada'))).status).toBe(401);
    expect(cn.findPeople).not.toHaveBeenCalled();
  });
  it('under two characters answers nothing without asking', async () => {
    expect(await (await GET(get('people-search', '?search=%20a%20'))).json()).toEqual({ people: [], more: false });
    expect(cn.findPeople).not.toHaveBeenCalled();
  });
  it('passes the trimmed text and a limit (5 by default, 50 at most), and returns the matches', async () => {
    const matches = { people: [{ individual: { id: 'p1', firstName: 'Ada', familyName: 'Example' }, homeNucleus: { id: 'n1', name: 'Maple Court' } }], more: true };
    vi.mocked(cn.findPeople).mockResolvedValue(matches as never);
    const res = await GET(get('people-search', '?search=%20ada%20ex%20'));
    expect(cn.findPeople).toHaveBeenCalledWith('ada ex', 5);
    expect(await res.json()).toEqual(matches);
    await GET(get('people-search', '?search=ada&limit=50'));
    expect(cn.findPeople).toHaveBeenLastCalledWith('ada', 50);
    await GET(get('people-search', '?search=ada&limit=500'));
    expect(cn.findPeople).toHaveBeenLastCalledWith('ada', 50);
    await GET(get('people-search', '?search=ada&limit=x'));
    expect(cn.findPeople).toHaveBeenLastCalledWith('ada', 5);
  });
  it('a server refusal is mapped, not a crash', async () => {
    vi.mocked(cn.findPeople).mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    expect((await GET(get('people-search', '?search=ada'))).status).toBe(403);
  });
});

describe('person-details GET without a nucleus (#220)', () => {
  it('reads the person with no nucleus; the server decides who may', async () => {
    vi.mocked(cn.getPersonDetails).mockResolvedValue({ canEdit: true } as never);
    const res = await getDetails(get('person-details', '?individualId=p1'));
    expect(res.status).toBe(200);
    expect(cn.getPersonDetails).toHaveBeenCalledWith('p1', null);
  });
  it('404 when not allowed or unknown; 401 signed out', async () => {
    vi.mocked(cn.getPersonDetails).mockResolvedValue(null);
    expect((await getDetails(get('person-details', '?individualId=p1'))).status).toBe(404);
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await getDetails(get('person-details', '?individualId=p1'))).status).toBe(401);
  });
  it('still needs the person', async () => {
    expect((await getDetails(get('person-details', ''))).status).toBe(400);
  });
});
