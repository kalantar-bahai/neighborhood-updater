import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { adminPeopleList, getSrpFailedChecks, getSrpDataWarnings, getSrpSearchBudget, endRole, getAccounts, getAdminClusters, getAdminPlaces, getAssignableRolesAt, getChangeLog, getHiddenPeople, getIndividualRoles, getInvitations, getMe, getItemTagsToFix, getLastReads, getSrpReadRequests, getSrpReadGroups, getSrpClusterReadPlan, requestSrpClusterRead, requestSrpCount, requestSrpLocalities, requestSrpRead, getSrpReadLocalities, resumeSrpRead, abandonSrpRead, getSrpPeopleMissing, resolveSrpPersonMissing, getPeopleNotInSrp, deletePerson, grantRole, inviteIndividual, removeAccess, resendInvitation, revokeInvitation, searchPeople } from './admin';
import { getPersonDetails } from './people';
import { PERSON_SUMMARY_SELECTION } from './types';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

describe('admin client', () => {
  const norm = (c: number) => {
    const body = JSON.parse(mockFetch.mock.calls[c][1].body as string);
    return { vars: body.variables, q: (body.query as string).replace(/\s+/g, ' ') };
  };

  test('getAdminClusters', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { adminClusters: [{ id: 'C1', name: 'Testville' }] } }));
    expect(await getAdminClusters()).toEqual([{ id: 'C1', name: 'Testville' }]);
    const { vars, q } = norm(0);
    expect(vars).toEqual({});
    expect(q).toContain('adminClusters { id name }');
  });

  test("getSrpSearchBudget: today's SRP searches (#657, cluster-notebook #792); null before the first login", async () => {
    const b = { day: '2026-12-30', searches: 212, perDay: 600, left: 388 };
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { srpSearchBudget: b } }));
    expect(await getSrpSearchBudget()).toEqual(b);
    expect(norm(0).q).toContain('srpSearchBudget { day searches perDay left }');
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { srpSearchBudget: null } }));
    expect(await getSrpSearchBudget()).toBeNull();
  });

  test('searchPeople with includeArchived reads where each is archived (#364)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { searchPeople: [] } }));
    await searchPeople('Testville', 'ana', 20, true);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ clusterName: 'Testville', search: 'ana', limit: 20, includeArchived: true });
    expect(q).toContain('searchPeople(clusterName: $clusterName, search: $search, limit: $limit, includeArchived: $includeArchived)');
    expect(q).toContain('archivedAt archivedIn }');
  });

  test('searchPeople without includeArchived asks nothing new', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { searchPeople: [] } }));
    await searchPeople('Testville', 'ana');
    const { q } = norm(0);
    expect(q).not.toContain('includeArchived');
    expect(q).not.toContain('archivedIn');
  });

  test('searchPeople sends cluster, search and limit (default 20)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { searchPeople: [] } }));
    expect(await searchPeople('Testville', 'ana')).toEqual([]);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ clusterName: 'Testville', search: 'ana', limit: 20 });
    expect(q).toContain('searchPeople(clusterName: $clusterName, search: $search, limit: $limit)');
    expect(q).toContain('ageCategory placePath hasAccess');
    expect(q).toContain('individual {');
    expect(q).toContain('pendingInvitation { id expiresAt }');
    // The finder's second line (#201): the address, null unless the caller may edit that person.
    expect(q).toMatch(/pendingInvitation \{ id expiresAt \} address/);
  });

  test('getPeopleNotInSrp sends the cluster and selects what searchPeople does', async () => {
    const person = { individual: { id: 'i1' }, ageCategory: null, placePath: ['Cluster A'], hasAccess: false, pendingInvitation: null };
    mockFetch.mockResolvedValue(jsonResponse({ data: { peopleNotInSrp: [person] } }));
    expect(await getPeopleNotInSrp('XX-001 Cluster A')).toEqual([person]);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ clusterName: 'XX-001 Cluster A' });
    expect(q).toContain('peopleNotInSrp(clusterName: $clusterName)');
    expect(q).toContain('individual {');
    expect(q).toContain('ageCategory placePath hasAccess pendingInvitation { id expiresAt }');
    expect(q).toContain('createdAt createdBy { ');
    expect(q).toContain('household { id contact { id } members { id firstName familyName middleNames nickname } }');
    // cluster-notebook #251: the SRP status and whether this caller may delete them, only on this list.
    expect(q).toContain('srpStatus srpStatusReason deleteRefusal');
  });

  test('deletePerson sends the id', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { deletePerson: true } }));
    expect(await deletePerson('i9')).toBe(true);
    expect(norm(0).vars).toEqual({ individualId: 'i9' });
    expect(norm(0).q).toContain('deletePerson(individualId: $individualId)');
  });

  describe('getChangeLog', () => {
    test('first page sends clusterName and limit 100 only', async () => {
      mockFetch.mockResolvedValue(jsonResponse({ data: { changeLog: [] } }));
      expect(await getChangeLog('XX-001 Cluster A')).toEqual([]);
      const { vars, q } = norm(0);
      expect(vars).toEqual({ clusterName: 'XX-001 Cluster A', limit: 100 });
      expect('before' in vars).toBe(false);
      expect('beforeId' in vars).toBe(false);
      expect(q).toContain('$limit: Int!');
      expect(q).toContain('$before: DateTime');
      expect(q).toContain('$beforeId: String');
      expect(q).toContain('id occurredAt actor {');
      expect(q).toMatch(/actor \{ [^}]*\} placeSync \{ status code birthdatePerson \{ [^}]*\} \} archivedAt \}/);
      expect(q).toContain('mutation entityType entityId changeType changes entityName reason names');
    });
    test('a page sends before and beforeId', async () => {
      mockFetch.mockResolvedValue(jsonResponse({ data: { changeLog: [] } }));
      await getChangeLog('XX-001 Cluster A', { before: '2026-11-24T14:05:00Z', beforeId: 'e9' });
      expect(norm(0).vars).toEqual({ clusterName: 'XX-001 Cluster A', limit: 100, before: '2026-11-24T14:05:00Z', beforeId: 'e9' });
    });
  });

  const INV = 'id individual {';
  test('getMe', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { me: null } }));
    expect(await getMe()).toBeNull();
    const { vars, q } = norm(0);
    expect(vars).toEqual({});
    expect(q).toContain('me {');
  });

  test('inviteIndividual sends every variable, nulls as null', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { inviteIndividual: { id: 'I1' } } }));
    const input = { individualId: '7', email: 'ana@example.org', role: null, entityId: null, expiresInDays: 30, replaceExisting: false };
    expect(await inviteIndividual(input)).toEqual({ id: 'I1' });
    const { vars, q } = norm(0);
    expect(vars).toEqual(input);
    expect(q).toContain('inviteIndividual(individualId: $individualId, email: $email, role: $role, entityId: $entityId, expiresInDays: $expiresInDays, replaceExisting: $replaceExisting)');
    expect(q).toContain(INV);
    expect(q).toContain('status invitedBy {');
    expect(q).toContain('createdAt expiresAt acceptedAt replacedBy');
  });

  test('resendInvitation and revokeInvitation send the id', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { resendInvitation: { id: 'I1' }, revokeInvitation: { id: 'I1' } } }));
    expect(await resendInvitation('I1')).toEqual({ id: 'I1' });
    expect(await revokeInvitation('I1')).toEqual({ id: 'I1' });
    expect(norm(0).vars).toEqual({ id: 'I1' });
    expect(norm(0).q).toContain('resendInvitation(id: $id)');
    expect(norm(1).vars).toEqual({ id: 'I1' });
    expect(norm(1).q).toContain('revokeInvitation(id: $id)');
  });

  test('removeAccess', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { removeAccess: true } }));
    expect(await removeAccess('7', true)).toBe(true);
    expect(norm(0).vars).toEqual({ individualId: '7', endRoles: true });
    expect(norm(0).q).toContain('removeAccess(individualId: $individualId, endRoles: $endRoles)');
  });

  test('getInvitations: every invitation in the cluster, of any status', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { invitations: [] } }));
    expect(await getInvitations('Testville')).toEqual([]);
    expect(norm(0).vars).toEqual({ clusterName: 'Testville' });
    expect(norm(0).q).toContain('invitations(clusterName: $clusterName) {');
  });

  test('getAccounts', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { accounts: [] } }));
    expect(await getAccounts('Testville')).toEqual([]);
    expect(norm(0).vars).toEqual({ clusterName: 'Testville' });
    expect(norm(0).q).toContain('accounts(clusterName: $clusterName)');
    expect(norm(0).q).toContain('email createdAt lastSeenAt disabledAt }');
  });

  test('getIndividualRoles', async () => {
    const roles = [{ id: 'R1', role: 'cso', entity: { id: 'C1', name: 'Testville', type: 'cluster' }, start: null }];
    mockFetch.mockResolvedValue(jsonResponse({ data: { individualRoles: roles } }));
    expect(await getIndividualRoles('7')).toEqual(roles);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ individualId: '7' });
    expect(q).toContain('individualRoles(individualId: $individualId) { id role entity { id name type } start }');
  });

  test('getAdminPlaces', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { adminPlaces: [{ id: 'P1', name: 'Testville', type: 'cluster', parentId: null, parentName: null }] } }));
    expect(await getAdminPlaces('Testville')).toHaveLength(1);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ clusterName: 'Testville' });
    expect(q).toContain('adminPlaces(clusterName: $clusterName) { id name type parentId parentName inSrp }');
  });

  test('getAssignableRolesAt', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { assignableRolesAt: [] } }));
    expect(await getAssignableRolesAt('P1')).toEqual([]);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ entityId: 'P1' });
    expect(q).toContain('assignableRolesAt(entityId: $entityId) { role permissions {');
  });

  test('grantRole returns the holding', async () => {
    const holding = { id: 'R2', role: 'contact', entity: { id: 'P1', name: 'Larkside', type: 'nucleus' }, start: '2026-11-24' };
    mockFetch.mockResolvedValue(jsonResponse({ data: { grantRole: holding } }));
    expect(await grantRole('7', 'contact', 'P1')).toEqual(holding);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ individualId: '7', role: 'contact', entityId: 'P1' });
    expect(q).toContain('grantRole(individualId: $individualId, role: $role, entityId: $entityId) { id role entity { id name type } start }');
  });

  test('endRole', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { endRole: true } }));
    expect(await endRole('R1')).toBe(true);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ roleId: 'R1' });
    expect(q).toContain('endRole(roleId: $roleId)');
  });

  test('getHiddenPeople', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { hiddenPeople: [] } }));
    expect(await getHiddenPeople('Testville')).toEqual([]);
    const { vars, q } = norm(0);
    expect(vars).toEqual({ clusterName: 'Testville' });
    expect(q).toContain('hiddenPeople(clusterName: $clusterName)');
    expect(q).toContain('nucleusName roles isResident hide { hiddenAt reason hiddenBy {');
    expect(q).toContain('household { id size address srpState srpProblem');
    expect(q).toContain('canArchive archive { id individualId action status code message');
    expect(q).toContain('archiveEffects { household roles login openActivities }');
  });

  test('getPersonDetails with null nucleus omits the variable and the argument', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { personDetails: null } }));
    expect(await getPersonDetails('I1', null)).toBeNull();
    const { vars, q } = norm(0);
    expect(vars).toEqual({ individualId: 'I1' });
    expect('nucleusName' in vars).toBe(false);
    expect(q).not.toContain('nucleusName');
  });

  test('getPersonDetails with a nucleus name still sends it', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { personDetails: null } }));
    await getPersonDetails('I1', 'Larkside');
    expect(norm(0).vars).toEqual({ individualId: 'I1', nucleusName: 'Larkside' });
  });
});

describe('getLastReads (#264)', () => {
  test('asks for every locality read the caller administers', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { lastReads: [{ cluster: 'North', locality: 'Locality A' }] } }));
    expect(await getLastReads()).toEqual([{ cluster: 'North', locality: 'Locality A' }]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query.replace(/\s+/g, ' ')).toContain('lastReads { cluster locality lastFinishedAt lastStatus lastDoneAt lastFullRostersAt lastRostersReadAt lastRequestedBy openStatus pausedReason openRequestId openRequestedAt openStartedAt }');
  });
});

describe('getItemTagsToFix (#278)', () => {
  test('asks for one cluster, with what is written and what to write instead', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { itemTagsToFix: [{ individualId: 'i1' }] } }));
    expect(await getItemTagsToFix('North')).toEqual([{ individualId: 'i1' }]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ clusterName: 'North' });
    expect(body.query.replace(/\s+/g, ' ')).toContain('itemTagsToFix(clusterName: $clusterName) { individualId name place written suggested unknown nearMiss }');
  });
});

describe('people possibly deleted in SRP (#319, cluster-notebook #310)', () => {
  const FIELDS = 'individualId name cluster locality place nucleus reason missingSince lastSeenAt readId householdSize householdContact roles rosterEntries hasLogin refusal';

  test("getSrpPeopleMissing lists one cluster's people", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { srpPeopleMissing: [{ individualId: 'i1' }] } }));
    expect(await getSrpPeopleMissing('North')).toEqual([{ individualId: 'i1' }]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ cluster: 'North' });
    expect(body.query.replace(/\s+/g, ' ')).toContain(`srpPeopleMissing(cluster: $cluster) { ${FIELDS} }`);
  });

  test('resolveSrpPersonMissing sends the person and the outcome', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { resolveSrpPersonMissing: { individualId: 'i1', outcome: 'DELETED' } } }));
    expect(await resolveSrpPersonMissing('i1', 'DELETED')).toEqual({ individualId: 'i1', outcome: 'DELETED' });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: 'i1', outcome: 'DELETED' });
    expect(body.query.replace(/\s+/g, ' ')).toContain('resolveSrpPersonMissing(individualId: $individualId, outcome: $outcome) { individualId outcome }');
  });
});

describe('SRP read requests (#311, cluster-notebook #289)', () => {
  const REQ = 'id cluster locality fullRosters status pausedReason error requestedAt startedAt finishedAt requestedBy currentPart parts { name done leftOut } sendingChangesSince kind what clusterRead { added updated clusterUpdated notInSrp skipped } groupId holdsAllReads';
  const one = { id: 'r1', cluster: 'North', locality: 'Locality A', status: 'pending' };

  // na #468 (cluster-notebook #499): what to read, a count that writes nothing, and the localities held.
  test('requestSrpRead asks for one locality and what to read', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { requestSrpRead: one } }));
    expect(await requestSrpRead('North', 'Locality A', 'ACTIVITIES')).toEqual(one);
    const { vars, q } = (() => { const b = JSON.parse(mockFetch.mock.calls[0][1].body as string); return { vars: b.variables, q: (b.query as string).replace(/\s+/g, ' ') }; })();
    expect(vars).toEqual({ cluster: 'North', locality: 'Locality A', what: 'ACTIVITIES', fullRosters: false });
    expect(q).toContain('$fullRosters: Boolean!');
    expect(q).toContain(`requestSrpRead(cluster: $cluster, locality: $locality, what: $what, fullRosters: $fullRosters) { ${REQ} }`);
  });

  // #551: administrators read "Everything" as a full read, so its rosters are all read; "Participants only" stays
  // incremental (lists SRP changed since the last read).
  test.each([['EVERYTHING', true], ['ROSTERS', false], ['NEIGHBOURHOODS', false]] as const)('requestSrpRead %s: fullRosters %s', async (what, full) => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { requestSrpRead: one } }));
    await requestSrpRead('North', 'Locality A', what);
    expect(JSON.parse(mockFetch.mock.calls[0][1].body as string).variables.fullRosters).toBe(full);
  });

  // #554 (cluster-notebook #596/#601): one read of every locality of a cluster, as a group.
  const GROUP = `id requestedAt requestedBy what fullRosters requests { ${REQ} } skipped { locality reason } counts { pending running paused failed done abandoned } done`;
  const group = { id: 'g1', requests: [one], skipped: [], done: false };
  test.each([['EVERYTHING', true], ['ACTIVITIES', false]] as const)('requestSrpClusterRead %s asks for the cluster, fullRosters %s', async (what, full) => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { requestSrpClusterRead: group } }));
    expect(await requestSrpClusterRead('North', what)).toEqual(group);
    const b = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(b.variables).toEqual({ cluster: 'North', what, fullRosters: full });
    const q = (b.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('($cluster: String!, $what: SrpReadWhat!, $fullRosters: Boolean!)');
    expect(q).toContain(`requestSrpClusterRead(cluster: $cluster, what: $what, fullRosters: $fullRosters) { ${GROUP} }`);
  });

  // #559 (cluster-notebook #604): what a cluster read would file, without filing anything.
  test('getSrpClusterReadPlan reads what a cluster read would do', async () => {
    const plan = { asks: [{ locality: 'Locality A', firstRead: true }], firstReads: 1, skipped: [] };
    mockFetch.mockResolvedValue(jsonResponse({ data: { srpClusterReadPlan: plan } }));
    expect(await getSrpClusterReadPlan('North', 'ACTIVITIES')).toEqual(plan);
    const b = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(b.variables).toEqual({ cluster: 'North', what: 'ACTIVITIES' });
    const q = (b.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('($cluster: String!, $what: SrpReadWhat!)');
    expect(q).toContain('srpClusterReadPlan(cluster: $cluster, what: $what) { asks { locality firstRead } firstReads skipped { locality reason } }');
  });

  test('getSrpReadGroups reads the newest groups of a cluster', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { srpReadGroups: [group] } }));
    expect(await getSrpReadGroups('North', 5)).toEqual([group]);
    const b = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(b.variables).toEqual({ cluster: 'North', limit: 5 });
    expect((b.query as string).replace(/\s+/g, ' ')).toContain(`srpReadGroups(cluster: $cluster, limit: $limit) { ${GROUP} }`);
  });

  test('requestSrpCount asks for a count of one locality', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { requestSrpCount: one } }));
    expect(await requestSrpCount('North', 'Locality A')).toEqual(one);
    expect(JSON.parse(mockFetch.mock.calls[0][1].body as string).variables).toEqual({ cluster: 'North', locality: 'Locality A' });
  });

  test('requestSrpLocalities reads one cluster: its localities and what changed', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { requestSrpLocalities: one } }));
    expect(await requestSrpLocalities('North')).toEqual(one);
    const b = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(b.variables).toEqual({ cluster: 'North' });
    expect(b.query.replace(/\s+/g, ' ')).toContain('requestSrpLocalities(cluster: $cluster) {');
  });

  test("getSrpReadLocalities lists one cluster's localities", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { srpReadLocalities: [{ locality: 'Locality A' }] } }));
    expect(await getSrpReadLocalities('North')).toEqual([{ locality: 'Locality A' }]);
    const b = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(b.variables).toEqual({ cluster: 'North' });
    expect(b.query.replace(/\s+/g, ' ')).toContain(`locality readable firstReadDone handMadePlaces openRequest { ${REQ} } lastCount { requestId focusNeighbourhoods people untaggedPeople childrensClasses juniorYouthGroups studyCircles }`);
  });

  test('resumeSrpRead and abandonSrpRead take the request id', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { resumeSrpRead: one } }));
    expect(await resumeSrpRead('r1')).toEqual(one);
    expect(JSON.parse(mockFetch.mock.calls[0][1].body as string).variables).toEqual({ id: 'r1' });
    mockFetch.mockResolvedValue(jsonResponse({ data: { abandonSrpRead: one } }));
    expect(await abandonSrpRead('r1')).toEqual(one);
    expect(JSON.parse(mockFetch.mock.calls[1][1].body as string).query).toContain('abandonSrpRead(id: $id)');
  });

  test("getSrpReadRequests lists one cluster's newest requests", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { srpReadRequests: [one] } }));
    expect(await getSrpReadRequests('North', 10)).toEqual([one]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ cluster: 'North', limit: 10 });
    expect(body.query.replace(/\s+/g, ' ')).toContain(`srpReadRequests(limit: $limit, cluster: $cluster) { ${REQ} }`);
  });
});

// Admin → Roles list (owner 2026-12-12; confirmed with cluster-notebook the same day, their #447).
describe('adminPeopleList', () => {
  test('the filters and the page, only those given', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { adminPeopleList: { people: [], total: 0, next: null, hiddenByFilters: 0, roleKeys: [] } } }));
    expect(await adminPeopleList('Testville', { search: 'ana', role: 'contact', placeId: 'L1', after: 'c2' })).toEqual({ people: [], total: 0, next: null, hiddenByFilters: 0, roleKeys: [] });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ clusterName: 'Testville', search: 'ana', role: 'contact', placeId: 'L1', after: 'c2', limit: 25 });
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('adminPeopleList(clusterName: $clusterName, search: $search, role: $role, noRole: $noRole, placeId: $placeId, limit: $limit, after: $after, involved: $involved, accountState: $accountState, anyAccessRole: $anyAccessRole, invitationState: $invitationState) {');
    expect(q).toContain('people { individual {');
    expect(q).toContain('} } total next hiddenByFilters roleKeys');
  });
  test('No role', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { adminPeopleList: { people: [], total: 0, next: null, hiddenByFilters: 0, roleKeys: [] } } }));
    await adminPeopleList('Testville', { noRole: true });
    expect(JSON.parse(mockFetch.mock.calls[0][1].body as string).variables).toEqual({ clusterName: 'Testville', noRole: true, limit: 25 });
  });
  // Admin → Roles (cluster-notebook #475, 2026-12-14).
  test('involved and the account state', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { adminPeopleList: { people: [], total: 0, next: null, hiddenByFilters: 0, roleKeys: [] } } }));
    await adminPeopleList('Testville', { involved: true, accountState: 'INVITED' });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ clusterName: 'Testville', involved: true, accountState: 'INVITED', limit: 25 });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('$involved: Boolean, $accountState: AccountState');
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('involved: $involved, accountState: $accountState');
  });
  // #673 (Q314, cn #810): any role with access, the invitation state, and why each row is listed.
  test('anyAccessRole, invitationState, and each row\'s listedFor and access', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { adminPeopleList: { people: [], total: 0, next: null, hiddenByFilters: 0, roleKeys: [] } } }));
    await adminPeopleList('Testville', { involved: true, anyAccessRole: true, accountState: 'NO_ACCOUNT', invitationState: 'NONE' });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ clusterName: 'Testville', involved: true, anyAccessRole: true, accountState: 'NO_ACCOUNT', invitationState: 'NONE', limit: 25 });
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('$anyAccessRole: Boolean, $invitationState: InvitationState');
    expect(q).toContain('anyAccessRole: $anyAccessRole, invitationState: $invitationState');
    expect(q).toContain('placePath roles { id role entity { id name type } start } listedFor access { hasAccount accessRemovedAt invitationState invitationExpiresAt invitationId deferral { deferredAt deferredBy { id firstName familyName middleNames nickname } } canInvite canDefer } }');
  });
  test('as many as were loaded, to read again', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { adminPeopleList: { people: [], total: 0, next: null, hiddenByFilters: 0, roleKeys: [] } } }));
    await adminPeopleList('Testville', { limit: 60 });
    expect(JSON.parse(mockFetch.mock.calls[0][1].body as string).variables).toEqual({ clusterName: 'Testville', limit: 60 });
  });
});

// #684 (Q310), cluster-notebook #820 part 1: people whose latest SRP check failed, oldest first.
describe('getSrpFailedChecks', () => {
  test('asks srpFailedChecks for the cluster, with the person and every field', async () => {
    const row = { person: { id: 'p1' }, failedAt: '2026-12-31T10:00:00Z', reason: "SRP didn't answer", errorKind: 'TIMEOUT', errorDetail: 'read timed out', retryAfter: null };
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { srpFailedChecks: [row] } }));
    expect(await getSrpFailedChecks('North')).toEqual([row]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.variables).toEqual({ cluster: 'North' });
    expect(body.query).toContain(`srpFailedChecks(cluster: $cluster) { person { ${PERSON_SUMMARY_SELECTION} } failedAt reason errorKind errorDetail retryAfter }`);
  });
  test('getSrpDataWarnings asks for the cluster\'s SRP data to check (#684 list 2)', async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { srpDataWarnings: [] } }));
    expect(await getSrpDataWarnings('North')).toEqual([]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.query).toContain(`srpDataWarnings(cluster: $cluster) { person { ${PERSON_SUMMARY_SELECTION} } code where message firstSeen lastSeen }`);
    expect(body.variables).toEqual({ cluster: 'North' });
  });
});
