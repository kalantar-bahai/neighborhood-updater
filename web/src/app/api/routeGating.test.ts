import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/access', () => ({ getNucleusPermissions: vi.fn() }));
vi.mock('@/lib/data', () => ({
  getRowData: vi.fn(), saveRowData: vi.fn(), createRowData: vi.fn(), deleteRowData: vi.fn(),
  activitiesFromClusterNotebook: vi.fn(),
  CodedError: class CodedError extends Error { code = ''; },
}));
vi.mock('@/lib/clusterNotebook', async () => (await import('./routeTestSupport')).backendMock(vi));

import { getNucleusPermissions } from '@/lib/access';
import * as data from '@/lib/data';
import * as cn from '@/lib/clusterNotebook';
import { NONE, get, perms, send } from './routeTestSupport';
import * as nucleus from './nucleus/route';
import * as counts from './nucleus/counts/route';
import * as pushSrp from './nucleus/push-srp/route';
import * as workers from './workers/route';
import * as individuals from './individuals/route';
import * as roles from './roles/route';
import * as people from './people/route';
import * as personDetails from './person-details/route';
import * as personLocation from './person-location/route';
import * as personCaution from './person-caution/route';
import * as hide from './hide/route';
import * as move from './move/route';
import * as locations from './locations/route';
import * as families from './families/route';
import * as spaces from './participation/spaces/route';
import * as records from './participation/records/route';
import * as activities from './activities/route';
import * as activityChanges from './activities/changes/route';
import * as initialData from './initial-data/route';

interface Case {
  name: string;
  call: () => Promise<Response>;
  // The permissions that must be refused.
  deny: ReturnType<typeof perms>;
  // Backend functions that must not run for a refused or signed-out caller.
  guarded: () => Mock[];
}

const writes = () => [
  data.saveRowData, data.createRowData, data.deleteRowData, cn.updateNucleusWorkers,
  cn.hideIndividual, cn.unhideIndividual, cn.moveIndividuals, cn.pushNucleusToSrp, cn.createHousehold,
  cn.addHouseholdMember, cn.removeHouseholdMember, cn.setHouseholdContact, cn.retryHouseholdSrp,
  cn.takeSrpHousehold, cn.createParticipationSpace, cn.updateParticipationSpace, cn.createParticipationRecord,
  cn.updateParticipationRecord, cn.deleteParticipationRecord, cn.updatePersonDetails, cn.recordLocation, cn.setCaution, cn.clearCaution,
  cn.addActivityPerson, cn.removeActivityPerson, cn.moveIndividuals, cn.completeStudyItem, cn.suspendActivity, cn.createActivity, cn.correctCompletedItem,
  cn.cancelActivityChange, cn.dismissActivityChange,
] as unknown as Mock[];
const reads = () => [
  data.getRowData, cn.getNucleusWorkers, cn.searchIndividuals, cn.getAssignableRoleDetails, cn.getNucleusPeople,
  cn.getMoveContext, cn.getPersonDetails, cn.getLocationOptions, cn.getNucleusHouseholds, cn.getNucleusCounts,
  cn.getParticipationSpaces, cn.getParticipationSpace, cn.getSpaceKinds, cn.getNucleusGroup, cn.getActivityList, cn.getActivity, cn.getStudyItems,
] as unknown as Mock[];

const noRead = perms({ canRead: false });
const noWrite = perms({ canWrite: false });
const noCreate = perms({ createableEntityTypes: [] });

const cases: Case[] = [
  { name: 'nucleus GET', call: () => nucleus.GET(get('nucleus', '?name=Alpha')), deny: noRead, guarded: reads },
  { name: 'nucleus POST', call: () => nucleus.POST(send('nucleus', 'POST', { name: 'Alpha', formData: { totalPop: '3' } })), deny: noWrite, guarded: writes },
  { name: 'nucleus DELETE', call: () => nucleus.DELETE(send('nucleus', 'DELETE', undefined, '?name=Alpha')), deny: perms({ canDelete: false }), guarded: writes },
  { name: 'nucleus PUT', call: () => nucleus.PUT(send('nucleus', 'PUT', { formData: { identity: { cluster: 'North' } } })), deny: noCreate, guarded: writes },
  { name: 'nucleus/counts GET', call: () => counts.GET(get('nucleus/counts', '?name=Alpha')), deny: noRead, guarded: reads },
  { name: 'nucleus/push-srp POST', call: () => pushSrp.POST(send('nucleus/push-srp', 'POST', { name: 'Alpha' })), deny: noCreate, guarded: writes },
  { name: 'workers GET', call: () => workers.GET(get('workers', '?nucleus=Alpha&type=promoter')), deny: noRead, guarded: reads },
  { name: 'workers POST', call: () => workers.POST(send('workers', 'POST', { nucleus: 'Alpha', type: 'promoter', personIds: ['p1'] })), deny: perms({ canAssignRoles: false }), guarded: writes },
  { name: 'roles GET', call: () => roles.GET(get('roles', '?nucleus=Alpha')), deny: perms({ canAssignRoles: false }), guarded: reads },
  { name: 'people GET', call: () => people.GET(get('people', '?nucleus=Alpha')), deny: noRead, guarded: reads },
  { name: 'person-details GET', call: () => personDetails.GET(get('person-details', '?nucleus=Alpha&individualId=i1')), deny: noRead, guarded: reads },
  { name: 'person-caution POST', call: () => personCaution.POST(send('person-caution', 'POST', { nucleus: 'Alpha', individualId: 'i1', warning: 'Call first', reason: null })), deny: noRead, guarded: writes },
  { name: 'person-caution DELETE', call: () => personCaution.DELETE(send('person-caution', 'DELETE', { nucleus: 'Alpha', individualId: 'i1' })), deny: noRead, guarded: writes },
  { name: 'person-location POST', call: () => personLocation.POST(send('person-location', 'POST', { nucleus: 'Alpha', individualId: 'i1', lat: 35.9, lng: -79, accuracy: 10 })), deny: noRead, guarded: writes },
  { name: 'person-details PATCH', call: () => personDetails.PATCH(send('person-details', 'PATCH', { nucleus: 'Alpha', individualId: 'i1', patch: { firstName: 'Ada' } })), deny: noRead, guarded: writes },
  { name: 'hide POST', call: () => hide.POST(send('hide', 'POST', { nucleus: 'Alpha', individualId: 'i1', hidden: true })), deny: noWrite, guarded: writes },
  { name: 'move POST', call: () => move.POST(send('move', 'POST', { nucleus: 'Alpha', individualId: 'i1', locationId: 'l1' })), deny: noWrite, guarded: writes },
  { name: 'locations GET', call: () => locations.GET(get('locations', '?cluster=North')), deny: noCreate, guarded: reads },
  { name: 'families GET', call: () => families.GET(get('families', '?nucleus=Alpha')), deny: noRead, guarded: reads },
  { name: 'families POST', call: () => families.POST(send('families', 'POST', { nucleus: 'Alpha', action: 'retry', householdId: 'h1' })), deny: noWrite, guarded: writes },
  { name: 'participation/spaces GET', call: () => spaces.GET(get('participation/spaces', '?nucleus=Alpha')), deny: noRead, guarded: reads },
  { name: 'participation/spaces POST', call: () => spaces.POST(send('participation/spaces', 'POST', { nucleus: 'Alpha', name: 'Space', kind: 'k', mode: 'RUNNING' })), deny: noWrite, guarded: writes },
  { name: 'participation/spaces PATCH', call: () => spaces.PATCH(send('participation/spaces', 'PATCH', { nucleus: 'Alpha', id: 's1', name: 'Renamed' })), deny: noWrite, guarded: writes },
  { name: 'participation/records POST', call: () => records.POST(send('participation/records', 'POST', { nucleus: 'Alpha', spaceId: 's1', date: '2026-01-05', count: 3 })), deny: noWrite, guarded: writes },
  { name: 'participation/records PATCH', call: () => records.PATCH(send('participation/records', 'PATCH', { nucleus: 'Alpha', id: 'r1', count: 2 })), deny: noWrite, guarded: writes },
  { name: 'participation/records DELETE', call: () => records.DELETE(send('participation/records', 'DELETE', { nucleus: 'Alpha', id: 'r1' })), deny: noWrite, guarded: writes },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'user_test' } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(cn.getNucleusFields).mockResolvedValue({ cluster: { name: 'North' } } as never);
});

describe.each(cases)('$name', ({ call, deny, guarded }) => {
  it('signed out: 401, and nothing is read or written', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    const res = await call();
    expect(res.status).toBe(401);
    expect(getNucleusPermissions).not.toHaveBeenCalled();
    for (const fn of [...guarded(), ...writes()]) expect(fn).not.toHaveBeenCalled();
  });

  it('lacking the permission: 403, and the backend is not called', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(deny);
    const res = await call();
    expect(res.status).toBe(403);
    for (const fn of guarded()) expect(fn).not.toHaveBeenCalled();
  });

  it('a caller with no permissions at all is refused too', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(NONE);
    expect((await call()).status).toBe(403);
    for (const fn of writes()) expect(fn).not.toHaveBeenCalled();
  });
});

// The activity screens' routes (#583, owner Q283 B): signed in is all this app checks. cluster-notebook is called as the
// caller and decides; its FORBIDDEN is a 403. No app-side copy of its rules.
const cnDecides: { name: string; call: () => Promise<Response>; backend: () => Mock }[] = [
  { name: 'individuals GET', call: () => individuals.GET(get('individuals', '?nucleus=Alpha&search=Test')), backend: () => cn.searchIndividuals as unknown as Mock },
  { name: 'activities GET (list)', call: () => activities.GET(get('activities', '?nucleus=Alpha&type=cc')), backend: () => cn.getActivityList as unknown as Mock },
  { name: 'activities GET (one)', call: () => activities.GET(get('activities', '?nucleus=Alpha&type=cc&activity=a1')), backend: () => cn.getActivity as unknown as Mock },
  { name: 'activities GET (study items)', call: () => activities.GET(get('activities', '?nucleus=Alpha&type=cc&items=1')), backend: () => cn.getStudyItems as unknown as Mock },
  { name: 'activities/changes POST (add)', call: () => activityChanges.POST(send('activities/changes', 'POST', { nucleus: 'Alpha', action: 'add', activityId: 'a1', individualId: 'i1', role: 'PARTICIPANT' })), backend: () => cn.addActivityPerson as unknown as Mock },
  { name: 'activities/changes POST (create)', call: () => activityChanges.POST(send('activities/changes', 'POST', { nucleus: 'Alpha', action: 'create', activityType: 'cc', startDate: '2026-12-04', studyItem: 'Grade 1', facilitators: [], participants: [] })), backend: () => cn.getNucleusGroup as unknown as Mock },
  { name: 'activities/changes POST (cancel)', call: () => activityChanges.POST(send('activities/changes', 'POST', { nucleus: 'Alpha', action: 'cancel', changeId: 'c1' })), backend: () => cn.cancelActivityChange as unknown as Mock },
  { name: 'activities/changes POST (place page)', call: () => activityChanges.POST(send('activities/changes', 'POST', { place: 'l1', action: 'dismiss', changeId: 'c1' })), backend: () => cn.dismissActivityChange as unknown as Mock },
];

describe.each(cnDecides)('$name: cluster-notebook decides', ({ call, backend }) => {
  it('signed out: 401, and nothing is read or written', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await call()).status).toBe(401);
    for (const fn of [...reads(), ...writes()]) expect(fn).not.toHaveBeenCalled();
  });

  it("signed in: asks cluster-notebook, with no permission check of this app's own", async () => {
    await call();
    expect(getNucleusPermissions).not.toHaveBeenCalled();
    expect(cn.getPlace).not.toHaveBeenCalled();
    expect(backend()).toHaveBeenCalled();
  });

  it("cluster-notebook's FORBIDDEN is a 403 with a JSON error", async () => {
    backend().mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    const res = await call();
    expect(res.status).toBe(403);
    expect(typeof (await res.json()).error).toBe('string');
  });

  it('anything else it throws is a 502 with a JSON error', async () => {
    backend().mockRejectedValue(new Error('upstream down'));
    const res = await call();
    expect(res.status).toBe(502);
    expect(typeof (await res.json()).error).toBe('string');
  });
});

describe('initial-data GET', () => {
  it('signed out: 401 and nothing is read', async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    const res = await initialData.GET();
    expect(res.status).toBe(401);
    expect(cn.getAllNuclei).not.toHaveBeenCalled();
  });

  // An LSA whose locality has no nucleus yet (#495) still gets Home, for the locality's page.
  it('refuses someone with nothing to open or create, and lets in someone with only a place', async () => {
    vi.mocked(cn.getAllNuclei).mockResolvedValue([]);
    vi.mocked(cn.getClusters).mockResolvedValue([]);
    vi.mocked(cn.getOpenablePlaces).mockResolvedValueOnce([]);
    expect((await initialData.GET()).status).toBe(403);
    const place = { id: 'l1', name: 'Sampleton', type: 'LOCALITY' as const, cluster: { id: 'c1', name: 'NC-1 Example' } };
    vi.mocked(cn.getOpenablePlaces).mockResolvedValueOnce([place]);
    const res = await initialData.GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ rows: [], openablePlaces: [place] });
  });
});

describe('nucleus POST identity fields', () => {
  const formData = () => ({
    totalPop: '9', identity: { name: 'Beta' }, locality: 'Somewhere', stage: 'Seed', auxBoard: 'x', narrative: 'ok',
  });

  it('strips identity-type fields when the caller lacks canChangeIdentity', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canWrite: true, canChangeIdentity: false }));
    vi.mocked(data.saveRowData).mockResolvedValue({} as never);
    const res = await nucleus.POST(send('nucleus', 'POST', { name: 'Alpha', formData: formData() }));
    expect(res.status).toBe(200);
    expect(data.saveRowData).toHaveBeenCalledWith('Alpha', { totalPop: '9', narrative: 'ok' });
  });

  it('passes them through when the caller has canChangeIdentity', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canWrite: true, canChangeIdentity: true }));
    vi.mocked(data.saveRowData).mockResolvedValue({} as never);
    await nucleus.POST(send('nucleus', 'POST', { name: 'Alpha', formData: formData() }));
    expect(data.saveRowData).toHaveBeenCalledWith('Alpha', formData());
  });
});

describe('workers POST role strings', () => {
  const post = (type: string, over: Record<string, unknown> = {}) =>
    workers.POST(send('workers', 'POST', { nucleus: 'Alpha', type, personIds: ['p1'], ...over }));

  beforeEach(() => {
    vi.mocked(cn.updateNucleusWorkers).mockResolvedValue([]);
  });

  it('refuses a role that is not assignable and not informal', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canAssignRoles: true, assignableRoles: ['contact'] }));
    for (const type of ['accompanier', 'cluster-admin', '', 'PROMOTER']) {
      const res = await post(type);
      expect(res.status).toBe(type === '' ? 400 : 403);
    }
    expect(cn.updateNucleusWorkers).not.toHaveBeenCalled();
  });

  it('allows the informal roles with no assignableRoles', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canAssignRoles: true, assignableRoles: [] }));
    expect((await post('promoter')).status).toBe(200);
    expect((await post('protagonist')).status).toBe(200);
    expect(cn.updateNucleusWorkers).toHaveBeenCalledTimes(2);
  });

  it('allows another role only when it is in assignableRoles', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canAssignRoles: true, assignableRoles: ['accompanier'] }));
    expect((await post('accompanier')).status).toBe(200);
    expect(cn.updateNucleusWorkers).toHaveBeenCalledWith('Alpha', 'accompanier', ['p1'], false);
  });

  it('informal roles still need canAssignRoles', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canAssignRoles: false, assignableRoles: ['promoter'] }));
    expect((await post('promoter')).status).toBe(403);
    expect(cn.updateNucleusWorkers).not.toHaveBeenCalled();
  });

  it('forwards includesHidden only when it is exactly true', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canAssignRoles: true }));
    await post('promoter', { includesHidden: true });
    await post('promoter', { includesHidden: 'true' });
    await post('promoter');
    expect(vi.mocked(cn.updateNucleusWorkers).mock.calls.map(c => c[3])).toEqual([true, false, false]);
  });
});

describe('nucleus PUT errors', () => {
  it('answers BAD_CLUSTER from the create with 400 and its message', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ createableEntityTypes: ['nucleus'] }));
    vi.mocked(data.createRowData).mockRejectedValue(Object.assign(new data.CodedError('Unknown cluster', 'BAD_CLUSTER'), { code: 'BAD_CLUSTER' }));
    const res = await nucleus.PUT(send('nucleus', 'PUT', { formData: { identity: { cluster: 'North' } } }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Unknown cluster' });
  });
});

describe('families POST refusal text', () => {
  it('words its own 403', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(noWrite);
    const res = await families.POST(send('families', 'POST', { nucleus: 'Alpha', action: 'retry', householdId: 'h1' }));
    expect(await res.json()).toEqual({ error: "You can't change this family." });
  });

  it('from a place’s page (#538): cluster-notebook checks each person, and its refusal is worded the same', async () => {
    vi.mocked(cn.createHousehold).mockResolvedValue({ id: 'h9' } as never);
    const res = await families.POST(send('families', 'POST', { place: 'l1', action: 'create', contactId: 'i1', memberIds: ['i2'] }));
    expect(res.status).toBe(200);
    expect(cn.createHousehold).toHaveBeenCalledWith('i1', ['i2']);
    expect(getNucleusPermissions).not.toHaveBeenCalled();
    vi.mocked(cn.removeHouseholdMember).mockRejectedValue(new cn.ClusterNotebookForbiddenError('x'));
    const refused = await families.POST(send('families', 'POST', { place: 'l1', action: 'remove', householdId: 'h1', individualId: 'i2' }));
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: "You can't change this family." });
    expect((await families.POST(send('families', 'POST', { place: 'l1', nucleus: 'Alpha', action: 'retry', householdId: 'h1' }))).status).toBe(400);
  });
});

// The permission is held on the nucleus's cluster, and only the nucleus record says which cluster that is,
// so the read has to come first. The cluster must never be taken from the request.
describe('nucleus/push-srp POST permission entity', () => {
  const post = () => pushSrp.POST(send('nucleus/push-srp', 'POST', { name: 'Alpha', cluster: 'Elsewhere' }));

  it('checks the cluster read from the nucleus, not one named in the request, and does not push when refused', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(noCreate);
    expect((await post()).status).toBe(403);
    expect(vi.mocked(getNucleusPermissions).mock.calls).toEqual([['North']]);
    expect(cn.pushNucleusToSrp).not.toHaveBeenCalled();
  });

  it('sends only the nucleus name for an allowed caller', async () => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ createableEntityTypes: ['nucleus'] }));
    vi.mocked(cn.pushNucleusToSrp).mockResolvedValue(true as never);
    expect((await post()).status).toBe(200);
    expect(vi.mocked(cn.pushNucleusToSrp).mock.calls).toEqual([['Alpha']]);
  });
});

describe('person-location POST (stage 4b)', () => {
  const post = (body: unknown) => personLocation.POST(send('person-location', 'POST', body));
  const valid = { nucleus: 'Alpha', individualId: 'i1', lat: 35.9, lng: -79.05, accuracy: 12 };
  beforeEach(() => { vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canRead: true })); });

  it('records the location and returns it', async () => {
    const loc = { lat: 35.9, lng: -79.05, accuracy: 12, recordedAt: '2026-12-02T15:00:00Z' };
    vi.mocked(cn.recordLocation).mockResolvedValue(loc);
    const res = await post(valid);
    expect(await res.json()).toEqual({ location: loc });
    expect(cn.recordLocation).toHaveBeenCalledWith('i1', 35.9, -79.05, 12);
  });
  it('refuses a missing person or a bad position without calling the backend', async () => {
    expect((await post({ ...valid, individualId: '' })).status).toBe(400);
    expect((await post({ ...valid, lat: 'x' })).status).toBe(400);
    expect((await post({ ...valid, lng: 200 })).status).toBe(400);
    expect((await post({ ...valid, accuracy: -1 })).status).toBe(400);
    expect(cn.recordLocation).not.toHaveBeenCalled();
  });
  it('words a refusal', async () => {
    vi.mocked(cn.recordLocation).mockRejectedValueOnce(new cn.ClusterNotebookForbiddenError('no'));
    expect(await (await post(valid)).json()).toEqual({ error: "You can't edit this person." });
    vi.mocked(cn.recordLocation).mockRejectedValueOnce(new cn.ClusterNotebookCodedError('m', 'ADDRESS_NOT_RECOGNISED', 'u'));
    const res = await post(valid);
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe('ADDRESS_NOT_RECOGNISED');
  });
});

describe('person-caution (stage 5)', () => {
  const post = (body: unknown) => personCaution.POST(send('person-caution', 'POST', body));
  const del = (body: unknown) => personCaution.DELETE(send('person-caution', 'DELETE', body));
  const valid = { nucleus: 'Alpha', individualId: 'i1', warning: ' Call the CSO first ', reason: ' ' };
  beforeEach(() => { vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canRead: true })); });

  it('sets a caution, trimmed, a blank reason as null', async () => {
    const caution = { warning: 'Call the CSO first', reason: null, setAt: '2026-12-02T15:00:00Z', canEdit: true };
    vi.mocked(cn.setCaution).mockResolvedValue(caution);
    expect(await (await post(valid)).json()).toEqual({ caution });
    expect(cn.setCaution).toHaveBeenCalledWith('i1', 'Call the CSO first', null);
  });
  it('clears a caution', async () => {
    vi.mocked(cn.clearCaution).mockResolvedValue(true);
    expect(await (await del({ nucleus: 'Alpha', individualId: 'i1' })).json()).toEqual({ cleared: true });
    expect(cn.clearCaution).toHaveBeenCalledWith('i1');
  });
  it('refuses a missing person, an empty or too long warning, or a too long reason without calling the backend', async () => {
    expect((await post({ ...valid, individualId: '' })).status).toBe(400);
    expect((await post({ ...valid, warning: '  ' })).status).toBe(400);
    expect((await post({ ...valid, warning: 'x'.repeat(201) })).status).toBe(400);
    expect((await post({ ...valid, reason: 'x'.repeat(1001) })).status).toBe(400);
    expect((await post({ ...valid, reason: 3 })).status).toBe(400);
    expect((await del({ nucleus: 'Alpha' })).status).toBe(400);
    expect(cn.setCaution).not.toHaveBeenCalled();
    expect(cn.clearCaution).not.toHaveBeenCalled();
  });
  it('words a refusal', async () => {
    vi.mocked(cn.setCaution).mockRejectedValueOnce(new cn.ClusterNotebookForbiddenError('no'));
    const res = await post(valid);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Only an Administrator or CSO can change a caution.' });
  });
});

describe('person-details PATCH', () => {
  const patch = (body: unknown) => personDetails.PATCH(send('person-details', 'PATCH', body));
  const valid = { nucleus: 'Alpha', individualId: 'i1', patch: { firstName: 'Ada', familyName: null } };
  beforeEach(() => {
    vi.mocked(getNucleusPermissions).mockResolvedValue(perms({ canRead: true }));
    vi.mocked(cn.getNucleusId).mockResolvedValue('n1');
  });

  it('saves the patch against the nucleus id and returns the details', async () => {
    vi.mocked(cn.updatePersonDetails).mockResolvedValue({ canEdit: true } as never);
    const res = await patch(valid);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ details: { canEdit: true } });
    expect(cn.updatePersonDetails).toHaveBeenCalledWith('i1', 'n1', { firstName: 'Ada', familyName: null }, null);
  });

  it('refuses a missing person or a bad patch without calling the backend', async () => {
    expect((await patch({ nucleus: 'Alpha', patch: { firstName: 'Ada' } })).status).toBe(400);
    const res = await patch({ ...valid, patch: { nickname: 'x' } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Unknown field: nickname' });
    expect(cn.updatePersonDetails).not.toHaveBeenCalled();
  });

  it('words a refusal from cluster-notebook', async () => {
    vi.mocked(cn.updatePersonDetails).mockRejectedValueOnce(new cn.ClusterNotebookForbiddenError('no'));
    let res = await patch(valid);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "You can't edit this person." });

    vi.mocked(cn.updatePersonDetails).mockRejectedValueOnce(new cn.ClusterNotebookCodedError('m', 'SEX_REQUIRED', 'u'));
    res = await patch(valid);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Choose their sex.', code: 'SEX_REQUIRED' });

    vi.mocked(cn.updatePersonDetails).mockRejectedValueOnce(new cn.ClusterNotebookCodedError('m', 'NOT_FOUND', 'u'));
    res = await patch(valid);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Person not found.', code: 'NOT_FOUND' });
  });

  it('answers 404 when the nucleus has no id', async () => {
    vi.mocked(cn.getNucleusId).mockResolvedValue(null);
    expect((await patch(valid)).status).toBe(404);
    expect(cn.updatePersonDetails).not.toHaveBeenCalled();
  });
});
