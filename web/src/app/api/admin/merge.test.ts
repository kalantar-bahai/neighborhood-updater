import { describe, it, expect, vi, beforeEach } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { ClusterNotebookCodedError, ClusterNotebookForbiddenError } from '@/lib/clusterNotebook';
import { get, send } from '../routeTestSupport';
import * as merge from './merge/route';
import * as clusters from './clusters/route';
import * as checkSrp from './merge/check-srp/route';

const signedIn = () => vi.mocked(auth).mockResolvedValue({ userId: 'u1' } as Awaited<ReturnType<typeof auth>>);

beforeEach(() => {
  vi.resetAllMocks();
  signedIn();
  vi.mocked(cn.canMergePeople).mockResolvedValue(true);
  vi.mocked(cn.getAdminClusters).mockResolvedValue([{ id: 'c1', name: 'North' }, { id: 'c2', name: 'South' }]);
  vi.mocked(cn.archivingInSrpOn).mockResolvedValue(false);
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

  it('can=1 (#679): whether they may merge, as a 200 either way, and nothing else read', async () => {
    expect(await (await merge.GET(get('admin/merge', '?can=1'))).json()).toEqual({ canMerge: true });
    vi.mocked(cn.canMergePeople).mockResolvedValue(false);
    const no = await merge.GET(get('admin/merge', '?can=1'));
    expect(no.status).toBe(200);
    expect(await no.json()).toEqual({ canMerge: false });
    expect(cn.getAdminClusters).not.toHaveBeenCalled();
  });

  it('can=1 signed out: 401', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await merge.GET(get('admin/merge', '?can=1'))).status).toBe(401);
  });

  it('with no people named, gives the clusters to search in', async () => {
    const res = await merge.GET(get('admin/merge'));
    expect(await res.json()).toEqual({ clusters: [{ id: 'c1', name: 'North' }, { id: 'c2', name: 'South' }], archivingInSrpOn: false });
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

describe("admin clusters carries today's SRP searches (#657)", () => {
  it('the budget, or null when the read fails, without breaking the page', async () => {
    const b = { day: '2026-12-30', searches: 212, perDay: 600, left: 388 };
    vi.mocked(cn.getSrpSearchBudget).mockResolvedValue(b);
    expect((await (await clusters.GET()).json()).srpSearches).toEqual(b);
    vi.mocked(cn.getSrpSearchBudget).mockRejectedValue(new Error('down'));
    const res = await clusters.GET();
    expect(res.status).toBe(200);
    expect((await res.json()).srpSearches).toBeNull();
  });
});

describe('starting a merge (step 2)', () => {
  const start = (body: unknown) => merge.POST(send('admin/merge', 'POST', body));
  const ok = { keepId: 'k', removeId: 'r', token: 't', keeper: { firstName: 'Ben' } };

  it('signed out: 401 and nothing is sent', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await start(ok)).status).toBe(401);
    expect(cn.startMerge).not.toHaveBeenCalled();
  });

  it('not an Administrator: 403 and nothing is sent', async () => {
    vi.mocked(cn.canMergePeople).mockResolvedValue(false);
    expect((await start(ok)).status).toBe(403);
    expect(cn.startMerge).not.toHaveBeenCalled();
  });

  it('starts the merge with the keeper patch', async () => {
    vi.mocked(cn.startMerge).mockResolvedValue({ id: 'm1' } as never);
    const res = await start(ok);
    expect(await res.json()).toEqual({ merge: { id: 'm1' } });
    expect(cn.startMerge).toHaveBeenCalledWith('k', 'r', 't', { firstName: 'Ben' }, null);
  });

  it('no patch when the person kept keeps everything', async () => {
    vi.mocked(cn.startMerge).mockResolvedValue({ id: 'm1' } as never);
    await start({ ...ok, keeper: null });
    expect(cn.startMerge).toHaveBeenCalledWith('k', 'r', 't', null, null);
  });

  it.each([
    ['a missing token', { ...ok, token: '' }],
    ['a missing person', { ...ok, removeId: '' }],
    ['an unknown field', { ...ok, keeper: { nickname: 'B' } }],
    ['items, which a merge does not choose', { ...ok, keeper: { items: [{ definitionId: 'd1', value: 'x' }] } }],
    ['a wrong value', { ...ok, keeper: { sex: 'OTHER' } }],
    ['an unknown record', { ...ok, keeperRecords: { nickname: 'B' } }],
    ['a registration without its flag', { ...ok, keeperRecords: { registration: { date: '2001-02-03' } } }],
    ['a registration date that is not a date', { ...ok, keeperRecords: { registration: { registered: true, date: 'soon' } } }],
    ["a Bahá'í ID that is not text", { ...ok, keeperRecords: { bahaiId: 7 } }],
  ])('refuses %s without sending', async (_, body) => {
    expect((await start(body)).status).toBe(400);
    expect(cn.startMerge).not.toHaveBeenCalled();
  });

  it('STALE asks to look again', async () => {
    vi.mocked(cn.startMerge).mockRejectedValue(new ClusterNotebookCodedError('x', 'STALE', 'x'));
    const res = await start(ok);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Something changed since this preview. Look at it again before merging.', code: 'STALE' });
  });

  it("a blocker is shown in cluster-notebook's words", async () => {
    vi.mocked(cn.startMerge).mockRejectedValue(new ClusterNotebookCodedError('x', 'INVITATION_PENDING', 'Ben Example has an invitation waiting.'));
    const res = await start(ok);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Ben Example has an invitation waiting.', code: 'INVITATION_PENDING' });
  });

  it.each(['PERSON_ARCHIVED', 'ARCHIVE_OPEN'])("archive blocker %s is shown in cluster-notebook's words", async code => {
    vi.mocked(cn.startMerge).mockRejectedValue(new ClusterNotebookCodedError('x', code, 'Ben Example is archived.'));
    const res = await start(ok);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Ben Example is archived.', code });
  });

  it("sends the chosen registration and Bahá'í ID (#379)", async () => {
    vi.mocked(cn.startMerge).mockResolvedValue({ id: 'm1' } as never);
    const keeperRecords = { registration: { registered: true, date: '2001-02-03' }, bahaiId: null };
    await start({ ...ok, keeperRecords });
    expect(cn.startMerge).toHaveBeenCalledWith('k', 'r', 't', { firstName: 'Ben' }, keeperRecords);
    await start({ ...ok, keeperRecords: { registration: null, bahaiId: 'X1' } });
    expect(cn.startMerge).toHaveBeenLastCalledWith('k', 'r', 't', { firstName: 'Ben' }, { registration: null, bahaiId: 'X1' });
  });

  it.each([
    ['REGISTRATION_DATE_REQUIRED', 'A registration needs its date. Choose the other registration, or set it in SRP by hand after the merge.'],
    ['REGISTRATION_DATE_WITHOUT_REGISTRATION', 'A registration date needs a registration. Look at the preview again.'],
  ])('%s is said in plain words', async (code, message) => {
    vi.mocked(cn.startMerge).mockRejectedValue(new ClusterNotebookCodedError('x', code, 'x'));
    const res = await start(ok);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: message, code });
  });

  it("a patch refusal uses the edit form's words", async () => {
    vi.mocked(cn.startMerge).mockRejectedValue(new ClusterNotebookCodedError('x', 'FIRST_NAME_REQUIRED', 'x'));
    const res = await start(ok);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Enter a first name.');
  });
});

describe('reading a started merge', () => {
  it('gives the merge', async () => {
    vi.mocked(cn.getPersonMerge).mockResolvedValue({ id: 'm1' } as never);
    expect(await (await merge.GET(get('admin/merge', '?id=m1'))).json()).toEqual({ merge: { id: 'm1' } });
    expect(cn.getPersonMerge).toHaveBeenCalledWith('m1');
  });
  it('404 when there is no such merge', async () => {
    vi.mocked(cn.getPersonMerge).mockResolvedValue(null);
    expect((await merge.GET(get('admin/merge', '?id=m1'))).status).toBe(404);
  });
});

describe('merges list, abandon and retry (step 3)', () => {
  it('lists open merges, or recent ones', async () => {
    vi.mocked(cn.getPersonMerges).mockResolvedValue([{ id: 'm1' }] as never);
    expect(await (await merge.GET(get('admin/merge', '?merges=open'))).json()).toEqual({ merges: [{ id: 'm1' }] });
    expect(cn.getPersonMerges).toHaveBeenLastCalledWith(true);
    await merge.GET(get('admin/merge', '?merges=all'));
    expect(cn.getPersonMerges).toHaveBeenLastCalledWith(false);
  });

  it('not an Administrator: no list, no abandon, no retry', async () => {
    vi.mocked(cn.canMergePeople).mockResolvedValue(false);
    expect((await merge.GET(get('admin/merge', '?merges=open'))).status).toBe(403);
    expect((await merge.PATCH(send('admin/merge', 'PATCH', { id: 'm1', action: 'abandon' }))).status).toBe(403);
    expect(cn.getPersonMerges).not.toHaveBeenCalled();
    expect(cn.abandonMerge).not.toHaveBeenCalled();
  });

  it('abandons or retries one merge', async () => {
    vi.mocked(cn.abandonMerge).mockResolvedValue({ id: 'm1', status: 'ABANDONED' } as never);
    vi.mocked(cn.retryMerge).mockResolvedValue({ id: 'm1', status: 'PENDING' } as never);
    expect(await (await merge.PATCH(send('admin/merge', 'PATCH', { id: 'm1', action: 'abandon' }))).json()).toEqual({ merge: { id: 'm1', status: 'ABANDONED' } });
    expect(await (await merge.PATCH(send('admin/merge', 'PATCH', { id: 'm1', action: 'retry' }))).json()).toEqual({ merge: { id: 'm1', status: 'PENDING' } });
    expect(cn.abandonMerge).toHaveBeenCalledWith('m1');
    expect(cn.retryMerge).toHaveBeenCalledWith('m1');
  });

  it('refuses a missing id or an unknown action without sending', async () => {
    expect((await merge.PATCH(send('admin/merge', 'PATCH', { action: 'abandon' }))).status).toBe(400);
    expect((await merge.PATCH(send('admin/merge', 'PATCH', { id: 'm1', action: 'undo' }))).status).toBe(400);
    expect(cn.abandonMerge).not.toHaveBeenCalled();
    expect(cn.retryMerge).not.toHaveBeenCalled();
  });

  it.each([
    ['NOT_ABANDONABLE', 'abandon', "This merge can't be stopped now. It has been refreshed."],
    ['NOT_RETRYABLE', 'retry', "This merge can't be tried again now. It has been refreshed."],
  ])('%s says so', async (code, action, text) => {
    vi.mocked(cn.abandonMerge).mockRejectedValue(new ClusterNotebookCodedError('x', code, 'x'));
    vi.mocked(cn.retryMerge).mockRejectedValue(new ClusterNotebookCodedError('x', code, 'x'));
    const res = await merge.PATCH(send('admin/merge', 'PATCH', { id: 'm1', action }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: text, code });
  });
});

describe('check again (step 4)', () => {
  it('asks SRP to check again', async () => {
    vi.mocked(cn.recheckMerge).mockResolvedValue({ id: 'm1', code: 'WAITING_FOR_SRP' } as never);
    const res = await merge.PATCH(send('admin/merge', 'PATCH', { id: 'm1', action: 'recheck' }));
    expect(await res.json()).toEqual({ merge: { id: 'm1', code: 'WAITING_FOR_SRP' } });
    expect(cn.recheckMerge).toHaveBeenCalledWith('m1');
  });
  it('NOT_WAITING_BY_HAND says so', async () => {
    vi.mocked(cn.recheckMerge).mockRejectedValue(new ClusterNotebookCodedError('x', 'NOT_WAITING_BY_HAND', 'x'));
    const res = await merge.PATCH(send('admin/merge', 'PATCH', { id: 'm1', action: 'recheck' }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("This merge isn't waiting for things done by hand any more. It has been refreshed.");
  });
  it('not an Administrator: nothing sent', async () => {
    vi.mocked(cn.canMergePeople).mockResolvedValue(false);
    expect((await merge.PATCH(send('admin/merge', 'PATCH', { id: 'm1', action: 'recheck' }))).status).toBe(403);
    expect(cn.recheckMerge).not.toHaveBeenCalled();
  });
});

describe("checking the removed person's activities in SRP (Q150 C)", () => {
  it('asks SRP for that person', async () => {
    vi.mocked(cn.checkSrpActivities).mockResolvedValue({ status: 'PENDING' } as never);
    const res = await checkSrp.POST(send('admin/merge/check-srp', 'POST', { individualId: 'r' }));
    expect(await res.json()).toEqual({ srpActivities: { status: 'PENDING' } });
    expect(cn.checkSrpActivities).toHaveBeenCalledWith('r');
  });
  it('not an Administrator, signed out or no one named: nothing is asked', async () => {
    vi.mocked(cn.canMergePeople).mockResolvedValue(false);
    expect((await checkSrp.POST(send('admin/merge/check-srp', 'POST', { individualId: 'r' }))).status).toBe(403);
    vi.mocked(cn.canMergePeople).mockResolvedValue(true);
    expect((await checkSrp.POST(send('admin/merge/check-srp', 'POST', {}))).status).toBe(400);
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await checkSrp.POST(send('admin/merge/check-srp', 'POST', { individualId: 'r' }))).status).toBe(401);
    expect(cn.checkSrpActivities).not.toHaveBeenCalled();
  });
});
