import { describe, test, expect, vi, beforeEach } from 'vitest';
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { canMergePeople, getMergePreview } from './merge';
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
      'fields { field keepValue removeValue suggested sentToSrp }',
      'activities { activity { id activityType title placeName localityName } studyItemTitle completed role coFacilitator outcome }',
      'household { outcome householdId message }',
      'localData { roles hides cautions contacts linkedContacts items itemsBothHave spaceRecords login }',
      'byHand { kind activity { id activityType title placeName localityName } studyItemTitle message }',
      'blockers { code message }',
      'token',
    ]) expect(q).toContain(part);
  });
});
