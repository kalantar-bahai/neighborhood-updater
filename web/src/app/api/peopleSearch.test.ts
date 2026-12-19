import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { get } from './routeTestSupport';
import { GET } from './people-search/route';
import { GET as getDetails, PATCH as patchDetails } from './person-details/route';
import { POST as postLocation } from './person-location/route';
import * as personCaution from './person-caution/route';
import * as leavingHousehold from './leaving-household/route';
import { send } from './routeTestSupport';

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
    expect(cn.findPeople).toHaveBeenCalledWith('ada ex', 5, false);
    expect(await res.json()).toEqual(matches);
    await GET(get('people-search', '?search=ada&limit=50'));
    expect(cn.findPeople).toHaveBeenLastCalledWith('ada', 50, false);
    await GET(get('people-search', '?search=ada&limit=500'));
    expect(cn.findPeople).toHaveBeenLastCalledWith('ada', 50, false);
    await GET(get('people-search', '?search=ada&limit=x'));
    expect(cn.findPeople).toHaveBeenLastCalledWith('ada', 5, false);
  });
  it('archived=1 asks for archived people too; cluster-notebook decides per person who sees them (Q174)', async () => {
    vi.mocked(cn.findPeople).mockResolvedValue({ people: [], more: false });
    await GET(get('people-search', '?search=ada&archived=1'));
    expect(cn.findPeople).toHaveBeenLastCalledWith('ada', 5, true);
    await GET(get('people-search', '?search=ada&archived=0'));
    expect(cn.findPeople).toHaveBeenLastCalledWith('ada', 5, false);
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

describe('saving without a nucleus (#220)', () => {
  it('person-details PATCH saves with no nucleus id; the server checks canEdit', async () => {
    vi.mocked(cn.updatePersonDetails).mockResolvedValue({ canEdit: true } as never);
    const res = await patchDetails(send('person-details', 'PATCH', { individualId: 'p1', patch: { firstName: 'Ada' } }));
    expect(res.status).toBe(200);
    expect(cn.updatePersonDetails).toHaveBeenCalledWith('p1', null, { firstName: 'Ada' }, null);
    expect(cn.getNucleusId).not.toHaveBeenCalled();
  });
  it('words a refusal and still checks the patch', async () => {
    vi.mocked(cn.updatePersonDetails).mockRejectedValueOnce(new cn.ClusterNotebookForbiddenError('no'));
    const res = await patchDetails(send('person-details', 'PATCH', { individualId: 'p1', patch: { firstName: 'Ada' } }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "You can't edit this person." });
    expect((await patchDetails(send('person-details', 'PATCH', { individualId: 'p1', patch: { nickname: 'x' } }))).status).toBe(400);
  });
  it('person-location POST records with no nucleus', async () => {
    vi.mocked(cn.recordLocation).mockResolvedValue({ lat: 1, lng: 2, accuracy: 3, recordedAt: 't' });
    const res = await postLocation(send('person-location', 'POST', { individualId: 'p1', lat: 1, lng: 2, accuracy: 3 }));
    expect(res.status).toBe(200);
    expect(cn.recordLocation).toHaveBeenCalledWith('p1', 1, 2, 3);
  });
  // #489: no nucleus, as the person may be open from anywhere; cluster-notebook checks who may.
  it('leaving-household sends the leaving to SRP again', async () => {
    const post = (body: object) => leavingHousehold.POST(send('leaving-household', 'POST', body));
    vi.mocked(cn.retryLeftHouseholdSrp).mockResolvedValue(null);
    expect((await post({ individualId: 'p1' })).status).toBe(200);
    expect(cn.retryLeftHouseholdSrp).toHaveBeenCalledWith('p1');
    expect((await post({})).status).toBe(400);
    vi.mocked(cn.retryLeftHouseholdSrp).mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    const refused = await post({ individualId: 'p1' });
    expect(refused.status).toBe(403);
    expect((await refused.json()).error).toBe("You can't change this family.");
  });

  it('person-caution sets and clears with no nucleus; the server checks Administrator/CSO', async () => {
    vi.mocked(cn.setCaution).mockResolvedValue({ warning: 'Call first', reason: null, setAt: 't', canEdit: true });
    const res = await personCaution.POST(send('person-caution', 'POST', { individualId: 'p1', warning: ' Call first ', reason: '' }));
    expect(res.status).toBe(200);
    expect(cn.setCaution).toHaveBeenCalledWith('p1', 'Call first', null);
    vi.mocked(cn.clearCaution).mockResolvedValue(true);
    expect((await personCaution.DELETE(send('person-caution', 'DELETE', { individualId: 'p1' }))).status).toBe(200);
    expect(cn.clearCaution).toHaveBeenCalledWith('p1');
    vi.mocked(cn.setCaution).mockRejectedValueOnce(new cn.ClusterNotebookForbiddenError('no'));
    const refused = await personCaution.POST(send('person-caution', 'POST', { individualId: 'p1', warning: 'Call first' }));
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: 'Only an Administrator or CSO can change a caution.' });
  });
});
