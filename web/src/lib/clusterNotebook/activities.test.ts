import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { getActivity, getActivityList, getUnlinkedActivities, linkActivity, unlinkActivity } from './activities';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

const sent = () => {
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  return { q: (body.query as string).replace(/\s+/g, ' '), vars: body.variables };
};

const roster = '{ people { individualId firstName familyName coFacilitator completed } others outsideRegion total }';

describe('getActivityList', () => {
  test("reads the group's neighbourhoods and its activities, with includeChildren as given", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { group: { nuclei: [{ id: 'n1', name: 'Maple Court' }], activityList: [{ id: 'a1' }] } } } }));
    expect(await getActivityList('Maple Court', true)).toEqual({ nuclei: [{ id: 'n1', name: 'Maple Court' }], activities: [{ id: 'a1' }] });
    const { q, vars } = sent();
    expect(vars).toEqual({ name: 'Maple Court', includeChildren: true });
    expect(q).toContain('group(includeChildren: $includeChildren) { nuclei { id name } activityList {');
    expect(q).toContain(`facilitators ${roster}`);
    expect(q).toContain('currentStudyItem { name shortName title startDate endDate completed completedCount');
  });

  test('is null for a nucleus that is not there', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    expect(await getActivityList('Gone', false)).toBeNull();
  });
});

describe('getActivity', () => {
  test('asks for one activity with its history; null when not visible', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { activity: null } }));
    expect(await getActivity('a1')).toBeNull();
    const { q, vars } = sent();
    expect(vars).toEqual({ id: 'a1' });
    expect(q).toContain('activity(id: $id) {');
    expect(q).toContain('completedStudyItems { name shortName title');
  });
});

describe('admin linking', () => {
  test('lists the unlinked activities of a cluster', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { unlinkedActivities: [{ id: 'a9' }] } }));
    expect(await getUnlinkedActivities('c1')).toEqual([{ id: 'a9' }]);
    const { q, vars } = sent();
    expect(vars).toEqual({ clusterId: 'c1' });
    expect(q).toContain('unlinkedActivities(clusterId: $clusterId) {');
  });

  test('links and unlinks, returning the activity', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { linkActivity: { id: 'a9', nucleusId: 'n1' } } }));
    expect(await linkActivity('a9', 'n1')).toEqual({ id: 'a9', nucleusId: 'n1' });
    expect(sent().vars).toEqual({ activityId: 'a9', nucleusId: 'n1' });
    vi.clearAllMocks();
    mockFetch.mockResolvedValue(jsonResponse({ data: { unlinkActivity: { id: 'a9', nucleusId: null } } }));
    expect(await unlinkActivity('a9')).toEqual({ id: 'a9', nucleusId: null });
    expect(sent().vars).toEqual({ activityId: 'a9' });
  });
});
