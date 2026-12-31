import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { auth } from '@clerk/nextjs/server';

vi.mock('@clerk/nextjs/server', () => ({ auth: vi.fn() }));
vi.mock('@/lib/clusterNotebook', async () => (await import('../routeTestSupport')).backendMock(vi));

import * as cn from '@/lib/clusterNotebook';
import { requireAdmin } from '@/lib/adminAccess';
import { get, send } from '../routeTestSupport';
import * as accounts from './accounts/route';
import * as addressMerges from './address-merges/route';
import * as clusters from './clusters/route';
import * as hidden from './hidden/route';
import * as invitations from './invitations/route';
import * as items from './items/route';
import * as log from './log/route';
import * as move from './move/route';
import * as itemTags from './item-tags/route';
import * as possibleDuplicates from './possible-duplicates/route';
import * as reads from './reads/route';
import * as activities from './activities/route';
import * as notInSrp from './not-in-srp/route';
import * as people from './people/route';
import * as peopleList from './people-list/route';
import * as person from './person/route';
import * as places from './places/route';
import * as roles from './roles/route';
import * as srpLeftOut from './srp-left-out/route';
import * as srpFailedChecks from './srp-failed-checks/route';
import * as srpDataWarnings from './srp-data-warnings/route';
import * as srpMissing from './srp-missing/route';
import * as srpSend from './srp-send/route';

const adminOf = (...names: string[]) =>
  vi.mocked(cn.getAdminClusters).mockResolvedValue(names.map(name => ({ name })) as never);
const signedOut = () => vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);

// Every function a route may call after the gate; none may run for a refused caller.
const behind = () => [
  cn.getAccounts, cn.removeAccess, cn.getMe, cn.canMergePeople, cn.getSrpSearchBudget, cn.getMergePreview, cn.startMerge, cn.getPersonMerge, cn.getPersonMerges, cn.abandonMerge, cn.retryMerge, cn.recheckMerge, cn.getHiddenPeople, cn.unhideIndividual,
  cn.getInvitations, cn.inviteIndividual, cn.resendInvitation, cn.revokeInvitation, cn.getChangeLog,
  cn.moveIndividuals, cn.getPeopleNotInSrp, cn.getAdminPersonSend, cn.sendPersonToSrp, cn.cancelSendPersonToSrp, cn.settleSendPersonToSrp, cn.deletePerson, cn.searchPeople, cn.adminPeopleList,
  cn.getPersonDetails, cn.getIndividualRoles, cn.getAdminPlaces, cn.getAssignableRolesAt, cn.grantRole, cn.endRole,
  cn.addressAliases, cn.mergeAddressNames, cn.unmergeAddressNames,
  cn.getLastReads, cn.getSrpReadRequests, cn.requestSrpRead, cn.resumeSrpRead, cn.abandonSrpRead, cn.getItemTagsToFix, cn.itemDefinitions, cn.createItemDefinition, cn.updateItemDefinition, cn.retireItemDefinition, cn.restoreItemDefinition,
  cn.getUnlinkedActivities, cn.linkActivity, cn.unlinkActivity,
  cn.getSrpLeftOut, cn.getPossibleDuplicates, cn.getSrpPeopleMissing, cn.resolveSrpPersonMissing,
] as unknown as Mock[];

const cluster = 'North';
// clusterScoped: the route names a cluster, so an administrator of a different cluster is refused too.
const cases: { name: string; clusterScoped: boolean; call: () => Promise<Response> }[] = [
  { name: 'activities GET', clusterScoped: true, call: () => activities.GET(get('admin/activities', `?cluster=${cluster}`)) },
  { name: 'activities POST', clusterScoped: true, call: () => activities.POST(send('admin/activities', 'POST', { cluster, activityId: 'a1', nucleusId: 'n1' })) },
  { name: 'activities DELETE', clusterScoped: true, call: () => activities.DELETE(send('admin/activities', 'DELETE', { cluster, activityId: 'a1' })) },
  { name: 'item-tags GET', clusterScoped: true, call: () => itemTags.GET(get('admin/item-tags', `?cluster=${cluster}`)) },
  { name: 'reads GET', clusterScoped: true, call: () => reads.GET(get('admin/reads', `?cluster=${cluster}`)) },
  { name: 'reads POST', clusterScoped: true, call: () => reads.POST(send('admin/reads', 'POST', { cluster, action: 'request', locality: 'A' })) },
  { name: 'accounts GET', clusterScoped: true, call: () => accounts.GET(get('admin/accounts', `?cluster=${cluster}`)) },
  { name: 'accounts DELETE', clusterScoped: true, call: () => accounts.DELETE(send('admin/accounts', 'DELETE', { cluster, individualId: 'i1' })) },
  { name: 'address-merges GET', clusterScoped: true, call: () => addressMerges.GET(get('admin/address-merges', `?cluster=${cluster}`)) },
  { name: 'address-merges POST', clusterScoped: true, call: () => addressMerges.POST(send('admin/address-merges', 'POST', { cluster, kind: 'STREET', alias: 'Elmwood St', name: 'Elm Street' })) },
  { name: 'address-merges DELETE', clusterScoped: true, call: () => addressMerges.DELETE(send('admin/address-merges', 'DELETE', { cluster, kind: 'STREET', alias: 'Elmwood St' })) },
  { name: 'clusters GET', clusterScoped: false, call: () => clusters.GET() },
  { name: 'hidden GET', clusterScoped: true, call: () => hidden.GET(get('admin/hidden', `?cluster=${cluster}`)) },
  { name: 'hidden POST', clusterScoped: true, call: () => hidden.POST(send('admin/hidden', 'POST', { cluster, individualId: 'i1', nucleusName: 'Alpha' })) },
  { name: 'invitations GET', clusterScoped: true, call: () => invitations.GET(get('admin/invitations', `?cluster=${cluster}`)) },
  // invitations POST and PATCH: open to anyone signed in since #673 (Q314; cluster-notebook decides): invitations/route.test.ts.
  { name: 'items GET', clusterScoped: true, call: () => items.GET(get('admin/items', `?cluster=${cluster}`)) },
  { name: 'items POST', clusterScoped: true, call: () => items.POST(send('admin/items', 'POST', { cluster, input: { name: 'School' } })) },
  { name: 'items PATCH', clusterScoped: true, call: () => items.PATCH(send('admin/items', 'PATCH', { cluster, id: 'd1', input: { name: 'School' } })) },
  { name: 'items PATCH retire', clusterScoped: true, call: () => items.PATCH(send('admin/items', 'PATCH', { cluster, id: 'd1', action: 'retire' })) },
  { name: 'log GET', clusterScoped: true, call: () => log.GET(get('admin/log', `?cluster=${cluster}`)) },
  { name: 'move POST', clusterScoped: true, call: () => move.POST(send('admin/move', 'POST', { cluster, individualId: 'i1', locationId: 'l1' })) },
  { name: 'not-in-srp GET', clusterScoped: true, call: () => notInSrp.GET(get('admin/not-in-srp', `?cluster=${cluster}`)) },
  { name: 'not-in-srp DELETE', clusterScoped: true, call: () => notInSrp.DELETE(send('admin/not-in-srp', 'DELETE', { cluster, individualId: 'i1' })) },
  { name: 'srp-send GET', clusterScoped: true, call: () => srpSend.GET(get('admin/srp-send', `?cluster=${cluster}&individualId=i1`)) },
  { name: 'srp-send POST', clusterScoped: true, call: () => srpSend.POST(send('admin/srp-send', 'POST', { cluster, individualId: 'i1', action: 'send' })) },
  { name: 'people GET', clusterScoped: true, call: () => people.GET(get('admin/people', `?cluster=${cluster}&q=Test`)) },
  { name: 'people-list GET', clusterScoped: true, call: () => peopleList.GET(get('admin/people-list', `?cluster=${cluster}`)) },
  { name: 'person GET', clusterScoped: false, call: () => person.GET(get('admin/person', '?id=i1')) },
  { name: 'places GET (cluster)', clusterScoped: true, call: () => places.GET(get('admin/places', `?cluster=${cluster}`)) },
  { name: 'places GET (entityId)', clusterScoped: false, call: () => places.GET(get('admin/places', '?entityId=e1')) },
  { name: 'roles POST', clusterScoped: false, call: () => roles.POST(send('admin/roles', 'POST', { individualId: 'i1', role: 'cso', entityId: 'e1' })) },
  { name: 'roles DELETE', clusterScoped: false, call: () => roles.DELETE(send('admin/roles', 'DELETE', { roleId: 'r1' })) },
  { name: 'possible-duplicates GET', clusterScoped: true, call: () => possibleDuplicates.GET(get('admin/possible-duplicates', `?cluster=${cluster}`)) },
  { name: 'srp-left-out GET', clusterScoped: true, call: () => srpLeftOut.GET(get('admin/srp-left-out', `?cluster=${cluster}`)) },
  { name: 'srp-failed-checks GET', clusterScoped: true, call: () => srpFailedChecks.GET(get('admin/srp-failed-checks', `?cluster=${cluster}`)) },
  { name: 'srp-data-warnings GET', clusterScoped: true, call: () => srpDataWarnings.GET(get('admin/srp-data-warnings', `?cluster=${cluster}`)) },
  { name: 'srp-missing GET', clusterScoped: true, call: () => srpMissing.GET(get('admin/srp-missing', `?cluster=${cluster}`)) },
  { name: 'srp-missing POST', clusterScoped: true, call: () => srpMissing.POST(send('admin/srp-missing', 'POST', { cluster, individualId: 'i1', outcome: 'DELETED' })) },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(auth).mockResolvedValue({ userId: 'user_test' } as Awaited<ReturnType<typeof auth>>);
});

describe('requireAdmin', () => {
  it('signed out: 401 without asking the backend', async () => {
    signedOut();
    const res = await requireAdmin('North');
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(401);
    expect(cn.getAdminClusters).not.toHaveBeenCalled();
  });

  it('no admin clusters: 403, with or without a cluster named', async () => {
    adminOf();
    expect(((await requireAdmin()) as Response).status).toBe(403);
    expect(((await requireAdmin('North')) as Response).status).toBe(403);
  });

  it('a cluster the caller does not administer: 403', async () => {
    adminOf('South');
    expect(((await requireAdmin('North')) as Response).status).toBe(403);
  });

  it('an empty cluster name is not administered either', async () => {
    adminOf('North');
    expect(((await requireAdmin('')) as Response).status).toBe(403);
  });

  it('returns the clusters when allowed, named or not', async () => {
    adminOf('North', 'South');
    expect(await requireAdmin('North')).toEqual({ clusters: [{ name: 'North' }, { name: 'South' }] });
    expect(await requireAdmin()).toEqual({ clusters: [{ name: 'North' }, { name: 'South' }] });
  });

  it('lets a backend failure propagate to the route', async () => {
    vi.mocked(cn.getAdminClusters).mockRejectedValue(new Error('upstream down'));
    await expect(requireAdmin()).rejects.toThrow('upstream down');
  });
});

describe.each(cases)('admin $name', ({ call, clusterScoped }) => {
  it('signed out: 401 and nothing behind the gate runs', async () => {
    signedOut();
    expect((await call()).status).toBe(401);
    for (const fn of behind()) expect(fn).not.toHaveBeenCalled();
  });

  it('not an administrator anywhere: 403 and nothing behind the gate runs', async () => {
    adminOf();
    expect((await call()).status).toBe(403);
    for (const fn of behind()) expect(fn).not.toHaveBeenCalled();
  });

  if (clusterScoped) {
    it('administrator of a different cluster: 403 and nothing behind the gate runs', async () => {
      adminOf('South');
      expect((await call()).status).toBe(403);
      for (const fn of behind()) expect(fn).not.toHaveBeenCalled();
    });
  }

  it('a backend permission failure comes back as JSON, not a crash', async () => {
    vi.mocked(cn.getAdminClusters).mockRejectedValue(new cn.ClusterNotebookForbiddenError('no'));
    const res = await call();
    expect(res.status).toBe(403);
    expect(typeof (await res.json()).error).toBe('string');
  });
});
