import { describe, test, expect, vi, beforeEach } from 'vitest';
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { abandonMerge, canMergePeople, recheckMerge, getMergePreview, getPersonMerge, getPersonMerges, retryMerge, startMerge } from './merge';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const body = (c = 0) => {
  const b = JSON.parse(mockFetch.mock.calls[c][1].body as string);
  return { vars: b.variables, q: (b.query as string).replace(/\s+/g, ' ') };
};

describe('merge client (Q134)', () => {
  test('canMergePeople asks the top-level field', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { canMergePeople: true } }));
    expect(await canMergePeople()).toBe(true);
    expect(body().q).toContain('{ canMergePeople }');
  });

  test('getMergePreview sends both ids and selects every part of the preview', async () => {
    const preview = { keepId: 'k', removeId: 'r', fields: [], activities: [], household: null, localData: null, byHand: [], blockers: [], token: 't' };
    mockFetch.mockResolvedValue(jsonResponse({ data: { mergePreview: preview } }));
    expect(await getMergePreview('k', 'r')).toEqual(preview);
    const { vars, q } = body();
    expect(vars).toEqual({ keepId: 'k', removeId: 'r' });
    expect(q).toContain('mergePreview(keepId: $keepId, removeId: $removeId)');
    for (const part of [
      'fields { field keepValue removeValue suggested sentToSrp differs }',
      'activities { activity { id activityType title placeName localityName } studyItemTitle completed role coFacilitator outcome }',
      'household { outcome householdId message }',
      'localData { roles cautions contacts linkedContacts items itemsBothHave spaceRecords login }',
      'byHand { kind activity { id activityType title placeName localityName } studyItemTitle message }',
      'blockers { code message }',
      'unarchivesFirst',
      'srpActivities { status requestedAt startedAt checkedAt error }',
      'outOfReach { type locality items { title role completed startDate completedDate } }',
      'records { field keepValue removeValue suggested sentToSrp differs }',
      'books { activityType studyItem title role completedDate copied byHandReason }',
      'token',
    ]) expect(q).toContain(part);
  });
});

describe('starting a merge (Q134 step 2)', () => {
  const MERGE = 'id keepId removeId keepName removeName status code message steps { kind done error } srpChanged requestedAt finishedAt byHandItems { kind activity { id activityType title placeName localityName } studyItemTitle message } byHandCheckedAt';

  test('startMerge sends both ids, the token and the keeper patch', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { startMerge: { id: 'm1' } } }));
    expect(await startMerge('k', 'r', 't', { firstName: 'Ada' })).toEqual({ id: 'm1' });
    const { vars, q } = body();
    expect(vars).toEqual({ keepId: 'k', removeId: 'r', token: 't', keeper: { firstName: 'Ada' } });
    expect(q).toContain('startMerge(keepId: $keepId, removeId: $removeId, token: $token, keeper: $keeper)');
    expect(q).toContain(`{ ${MERGE} }`);
  });

  test('startMerge with nothing to change sends no patch', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { startMerge: { id: 'm1' } } }));
    await startMerge('k', 'r', 't', null);
    expect(body().vars).toEqual({ keepId: 'k', removeId: 'r', token: 't', keeper: null });
  });

  test('startMerge sends the chosen registration and Bahá\'í ID only when there are some (#379)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { startMerge: { id: 'm1' } } }));
    await startMerge('k', 'r', 't', null, { registration: { registered: true, date: '2001-02-03' }, bahaiId: null });
    const { vars, q } = body();
    expect(vars).toEqual({ keepId: 'k', removeId: 'r', token: 't', keeper: null, keeperRecords: { registration: { registered: true, date: '2001-02-03' }, bahaiId: null } });
    expect(q).toContain('$keeperRecords: MergeKeeperRecords');
    expect(q).toContain('keeper: $keeper, keeperRecords: $keeperRecords)');
    mockFetch.mockClear();
    await startMerge('k', 'r', 't', null, null);
    expect(body().vars).not.toHaveProperty('keeperRecords');
    expect(body().q).not.toContain('keeperRecords');
  });

  test('personMerge reads one merge', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { personMerge: { id: 'm1' } } }));
    expect(await getPersonMerge('m1')).toEqual({ id: 'm1' });
    const { vars, q } = body();
    expect(vars).toEqual({ id: 'm1' });
    expect(q).toContain(`personMerge(id: $id) { ${MERGE} }`);
  });
});

describe('open merges, abandon and retry (Q134 step 3)', () => {
  const MERGE = 'id keepId removeId keepName removeName status code message steps { kind done error } srpChanged requestedAt finishedAt byHandItems { kind activity { id activityType title placeName localityName } studyItemTitle message } byHandCheckedAt';

  test('personMerges lists open merges by default', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { personMerges: [{ id: 'm1' }] } }));
    expect(await getPersonMerges(true)).toEqual([{ id: 'm1' }]);
    const { vars, q } = body();
    expect(vars).toEqual({ open: true });
    expect(q).toContain(`personMerges(open: $open) { ${MERGE} }`);
  });

  test('abandonMerge and retryMerge send the id', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { abandonMerge: { id: 'm1' } } }));
    expect(await abandonMerge('m1')).toEqual({ id: 'm1' });
    expect(body().q).toContain(`abandonMerge(id: $id) { ${MERGE} }`);
    mockFetch.mockResolvedValue(jsonResponse({ data: { retryMerge: { id: 'm1' } } }));
    expect(await retryMerge('m1')).toEqual({ id: 'm1' });
    expect(body(1).q).toContain(`retryMerge(id: $id) { ${MERGE} }`);
    expect(body(1).vars).toEqual({ id: 'm1' });
  });
});

describe('by hand in SRP (Q134 step 4)', () => {
  test('recheckMerge sends the id', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { recheckMerge: { id: 'm1' } } }));
    expect(await recheckMerge('m1')).toEqual({ id: 'm1' });
    expect(body().vars).toEqual({ id: 'm1' });
    expect(body().q).toContain('recheckMerge(id: $id) { id ');
    expect(body().q).toContain('byHandItems { kind');
  });
});
