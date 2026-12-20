import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { createParticipationRecord, createParticipationSpace, deleteParticipationRecord, getParticipationSpace, getParticipationSpaces, getSpaceKinds, updateParticipationRecord, updateParticipationSpace } from './participation';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

describe('participation spaces', () => {
  const space = (id: string) => ({ id, name: `Space ${id}`, kind: 'reflection', mode: 'EACH_TIME', createdAt: '2026-11-01T00:00:00Z', archivedAt: null, recordCount: 0, total: 0, latestRecord: null });

  test('getParticipationSpaces returns nucleusId and spaces, null for an unknown nucleus', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { nucleus: { id: 'n1', participationSpaces: [space('s1')] } } }));
    expect(await getParticipationSpaces({ nucleus: 'Alpha' })).toEqual({ id: 'n1', spaces: [space('s1')] });
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { nucleus: null } }));
    expect(await getParticipationSpaces({ nucleus: 'Nope' })).toBeNull();
  });

  test('getParticipationSpace picks the space by id, null when absent', async () => {
    const detail = { ...space('s2'), records: [], people: { recordCount: 0, people: [] } };
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { participationSpaces: [{ ...space('s1'), records: [], people: { recordCount: 0, people: [] } }, detail] } } }));
    expect(await getParticipationSpace({ nucleus: 'Alpha' }, 's2', '2026-09-04')).toEqual(detail);
    expect(await getParticipationSpace({ nucleus: 'Alpha' }, 'zzz', '2026-09-04')).toBeNull();
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('participationSpaces(includeArchived: true)');
    // Archived people stay on records, marked (Q172).
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toMatch(/note people \{ [^}]*\} placeSync \{ status code birthdatePerson \{ [^}]*\} \} archivedAt \} createdAt/);
    expect(q).toMatch(/people \{ individual \{ [^}]*\} placeSync \{ status code birthdatePerson \{ [^}]*\} \} archivedAt \} records \}/);
    expect(body.variables).toEqual({ name: 'Alpha', since: '2026-09-04', limit: 20, offset: 0 });
  });

  test('createParticipationSpace sends the mode as a SpaceMode', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { createParticipationSpace: space('s3') } }));
    expect(await createParticipationSpace({ nucleus: 'Alpha' }, 'n1', 'Space s3', 'reflection', 'EACH_TIME')).toEqual(space('s3'));
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('$mode: SpaceMode!');
    expect(body.variables).toEqual({ nucleusId: 'n1', name: 'Space s3', kind: 'reflection', mode: 'EACH_TIME' });
  });

  test('updateParticipationSpace sends only the given fields', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { updateParticipationSpace: space('s1') } }));
    await updateParticipationSpace('s1', { archived: false });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('updateParticipationSpace(id: $id, name: $name, kind: $kind, archived: $archived)');
    expect(body.variables).toEqual({ id: 's1', archived: false });
  });

  test('createParticipationRecord sends the date as a Date and the people as ids', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { createParticipationRecord: { id: 'r1' } } }));
    await createParticipationRecord('s1', { date: '2026-11-20', count: 7, note: null, personIds: ['p1'] });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('$date: Date!');
    expect(body.query).toContain('$personIds: [String!]');
    expect(body.variables).toEqual({ spaceId: 's1', date: '2026-11-20', count: 7, note: null, personIds: ['p1'] });
  });

  test('deleteParticipationRecord returns the result', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { deleteParticipationRecord: true } }));
    expect(await deleteParticipationRecord('r1')).toBe(true);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('deleteParticipationRecord(id: $id)');
    expect(body.variables).toEqual({ id: 'r1' });
  });

  test('getSpaceKinds returns the kinds', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { spaceKinds: [{ key: 'reflection', label: 'Reflection' }] } }));
    expect(await getSpaceKinds()).toEqual([{ key: 'reflection', label: 'Reflection' }]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('spaceKinds { key label }');
  });

  test('updateParticipationRecord sends only the given variables; note null clears', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { updateParticipationRecord: { id: 'r1' } } }));
    await updateParticipationRecord('r1', { note: null });
    const vars = JSON.parse(mockFetch.mock.calls[0][1].body).variables;
    expect(vars).toEqual({ id: 'r1', note: null });
    expect('count' in vars).toBe(false);
  });

  test("a place's spaces are asked for by its id, and a new one is made there", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { place: { id: 'p1', participationSpaces: [space('s1')] } } }));
    expect(await getParticipationSpaces({ place: 'p1' })).toEqual({ id: 'p1', spaces: [space('s1')] });
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { createParticipationSpace: space('s3') } }));
    await createParticipationSpace({ place: 'p1' }, 'p1', 'Space s3', 'reflection', 'EACH_TIME');
    const [read, made] = mockFetch.mock.calls.slice(-2).map(c => JSON.parse(c[1].body as string));
    expect(read.query).toContain('place(id: $id)');
    expect(made.variables).toEqual({ placeId: 'p1', name: 'Space s3', kind: 'reflection', mode: 'EACH_TIME' });
  });
});
