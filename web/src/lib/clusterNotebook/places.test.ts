import { test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })) }));

import { changeAssembly, getPlace, getPlaceBoundaries, getPlaceCounts, getPlaceList, updatePlace } from './places';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('fetch', mockFetch); });

test('asks for the place by id, and is null when there is none to open', async () => {
  mockFetch.mockResolvedValue(jsonResponse({ data: { place: null } }));
  expect(await getPlace('p1')).toBeNull();
  const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  expect(body.variables).toEqual({ id: 'p1' });
  expect(body.query).toContain('place(id: $id)');
});

test('asks for all the counts at once, and is null when there is no place to open', async () => {
  mockFetch.mockResolvedValueOnce(jsonResponse({ data: { place: { counts: [{ side: 'EVERYONE' }], feastAverage: 4.5, holyDayAverage: null } } }));
  expect(await getPlaceCounts('p1')).toEqual({ counts: [{ side: 'EVERYONE' }], feastAverage: 4.5, holyDayAverage: null });
  const query = JSON.parse(mockFetch.mock.calls[0][1].body as string).query;
  expect(query).toContain('counts { side registered');
  // Both sides of the activities table at once (#538), as the counts are.
  expect(query).toMatch(/everyone: activityTotals\(side: EVERYONE\) \{ devotionalGathering \{ number participants participantsFof waiting \{ number participants \} notInSrp \{ participants facilitators \} \}/);
  expect(query).toContain('notInNucleus: activityTotals(side: NOT_IN_NUCLEUS)');
  mockFetch.mockResolvedValueOnce(jsonResponse({ data: { place: null } }));
  expect(await getPlaceCounts('p1')).toBeNull();
});

test("asks for a place's shapes and its own outline, and is null when there is no place to open", async () => {
  const geometry = { type: 'Polygon', coordinates: [] };
  const boundaries = [{ kind: 'drawn', source: 'test', name: 'Alpha', key: null, geometry, validFrom: '2026-12-01T00:00:00Z', nuclei: [{ id: 'n1', name: 'Alpha' }] }];
  const outline = (name: string) => ({ source: 'test', name, geometry, validFrom: '2026-12-01T00:00:00Z' });
  const answer = (o: unknown) => mockFetch.mockResolvedValueOnce(jsonResponse({ data: { place: { boundaries, outline: o } } }));
  // A locality's town outline; a cluster's own border (#540: its counties', cluster-notebook #568), never its localities'.
  answer(outline('Sampleton'));
  expect(await getPlaceBoundaries('p1')).toEqual({ boundaries, outlines: [outline('Sampleton')] });
  answer(outline('NC-1 Example'));
  expect((await getPlaceBoundaries('c1'))?.outlines.map(o => o.name)).toEqual(['NC-1 Example']);
  answer(null);
  expect((await getPlaceBoundaries('p1'))?.outlines).toEqual([]);
  const { query } = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  expect(query).toContain('boundaries { kind source name key geometry validFrom nuclei { id name } }');
  expect(query).toContain('outline { source name geometry validFrom }');
  expect(query).not.toContain('localities');
  mockFetch.mockResolvedValueOnce(jsonResponse({ data: { place: null } }));
  expect(await getPlaceBoundaries('p1')).toBeNull();
});

test('asks for one page of a list, with only the filters that list has', async () => {
  const q = { id: 'p1', side: 'EVERYONE', registered: 'REGISTERED', search: '', sort: 'NAME', finished: true, offset: 50, filter: 'resident', age: 'all', type: null } as const;
  mockFetch.mockImplementation(async () => jsonResponse({ data: { place: { list: { total: 0, activities: [] } } } }));
  expect(await getPlaceList({ ...q, kind: 'families' })).toEqual({ total: 0, rows: [] });
  await getPlaceList({ ...q, kind: 'activities' });
  const [families, activities] = mockFetch.mock.calls.map(c => JSON.parse(c[1].body as string));
  expect(families.variables).toEqual({ id: 'p1', side: 'EVERYONE', registered: 'REGISTERED', search: null, sort: 'NAME', offset: 50, limit: 50, filter: 'RESIDENT', ageCategory: null });
  expect(activities.variables).toEqual({ id: 'p1', side: 'EVERYONE', finished: true, activityType: null, offset: 50, limit: 50 });
  mockFetch.mockResolvedValueOnce(jsonResponse({ data: { place: null } }));
  expect(await getPlaceList({ ...q, kind: 'people' })).toBeNull();
});

test("changes an Assembly, sending only what was changed, and gives it back as it now is", async () => {
  const answer = { canEdit: true, members: [] };
  mockFetch.mockImplementation(async () => jsonResponse({ data: { assembly: answer } }));
  expect(await changeAssembly({ id: 'p1', action: 'member', individualId: 'i1', offices: [] })).toEqual(answer);
  await changeAssembly({ id: 'p1', action: 'remove', individualId: 'i1' });
  const sent = mockFetch.mock.calls.map(c => JSON.parse(c[1].body as string));
  expect(sent.map(b => b.variables)).toEqual([{ id: 'p1', individualId: 'i1', offices: [] }, { id: 'p1', individualId: 'i1' }]);
  expect(sent.map(b => /setAssemblyMember|removeAssemblyMember/.exec(b.query)?.[0])).toEqual(['setAssemblyMember', 'removeAssemblyMember']);
  // Someone who took themselves off can't see it any more.
  mockFetch.mockResolvedValueOnce(jsonResponse({ data: { assembly: null } }));
  expect(await changeAssembly({ id: 'p1', action: 'remove', individualId: 'i1' })).toBeNull();
});

test("edits a place's own fields, null clearing one", async () => {
  const answer = { id: 'p1', name: 'Rivertown', type: 'LOCALITY', cluster: { id: 'c1', name: 'NC-1 Example' }, groupOfClusters: null, population: null, populationSource: null, households: 4, householdsSource: null, roles: [], nuclei: [], localities: [], narrative: 'Text', clusterSrp: null, localitySrp: null };
  mockFetch.mockResolvedValueOnce(jsonResponse({ data: { updatePlace: answer } }));
  expect(await updatePlace('p1', { population: null })).toMatchObject({ id: 'p1', population: null, households: 4, narrative: 'Text' });
  expect(JSON.parse(mockFetch.mock.calls[0][1].body as string).variables).toEqual({ id: 'p1', input: { population: null } });
});
