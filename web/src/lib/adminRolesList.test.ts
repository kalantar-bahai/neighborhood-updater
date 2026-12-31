import { describe, expect, test } from 'vitest';
import type { AdminPlace, RoleHolding } from './clusterNotebook';
import { accountFilterOptions, invitationFilterOptions, listParams, placeFilterOptions, placesUnder, relist, roleFilterOptions, rolesLine } from './adminRolesList';

// Admin → Roles list (owner, 2026-12-12).
describe('roleFilterOptions', () => {
  test('All, Any role with access (#673), each role held (by its label), No role', () => {
    expect(roleFilterOptions(['ATC-Collaborator', 'accompanier', 'contact'])).toEqual([
      { key: 'all', label: 'All roles' },
      { key: 'access', label: 'Any role with access' },
      { key: 'ATC-Collaborator', label: 'ATC collaborator' },
      { key: 'accompanier', label: 'Accompanying' },
      { key: 'contact', label: 'Contact' },
      { key: 'none', label: 'No role' },
    ]);
  });
});

describe('placeFilterOptions', () => {
  const p = (id: string, name: string, type: AdminPlace['type'], parentId: string | null): AdminPlace =>
    ({ id, name, type, parentId, parentName: null, inSrp: true });
  test('All, then each locality with its neighborhoods under it', () => {
    const places = [
      p('C', 'Testville', 'cluster', null),
      p('L1', 'Locality B', 'locality', 'C'), p('S1', 'Maple Court setting', 'setting', 'L1'), p('N1', 'Maple Court', 'nucleus', 'S1'),
      p('N2', 'Maple Annex', 'nucleus', 'N1'),
      p('L2', 'Locality A', 'locality', 'C'),
    ];
    expect(placeFilterOptions(places)).toEqual([
      { key: 'all', label: 'All places' },
      { key: 'L1', label: 'Locality B' },
      { key: 'N1', label: ' Maple Court' },
      { key: 'N2', label: '  Maple Annex' },
      { key: 'L2', label: 'Locality A' },
    ]);
  });
});

describe('rolesLine', () => {
  const h = (role: string, place: string | null): RoleHolding => ({ id: role + place, role, entity: place ? { id: place, name: place, type: 'nucleus' } : null, start: null });
  test('each role with where it is held; Administrator alone', () => {
    expect(rolesLine([h('accompanier', 'Maple Court'), h('Administrator', null)])).toEqual({ text: 'Accompanying at Maple Court · Administrator', more: 0 });
  });
  test('two, and how many more (shown on its own, so it is never cut off)', () => {
    expect(rolesLine([h('contact', 'A'), h('promoter', 'B'), h('member', 'C'), h('member', 'D')])).toEqual({ text: 'Contact at A · Promoting at B', more: 2 });
  });
  test('none', () => {
    expect(rolesLine([])).toEqual({ text: '', more: 0 });
  });
  // Review of #416: the reason they match comes first, never behind "+N".
  test('with a role filter, that role first; with a place filter, the one held there first', () => {
    const roles = [h('contact', 'A'), h('promoter', 'B'), h('member', 'C')];
    expect(rolesLine(roles, { role: 'member' }).text).toBe('Member at C · Contact at A');
    expect(rolesLine(roles, { places: new Set(['B']) }).text).toBe('Promoting at B · Contact at A');
    expect(rolesLine([...roles, h('member', 'B')], { role: 'member', places: new Set(['B']) }).text).toBe('Member at B · Member at C');
  });
});

describe('placesUnder', () => {
  test('a place and everything under it', () => {
    const p = (id: string, parentId: string | null) => ({ id, name: id, type: 'nucleus' as const, parentId, parentName: null, inSrp: true });
    expect([...placesUnder([p('C', null), p('L', 'C'), p('S', 'L'), p('N', 'S'), p('M', 'N'), p('X', 'C')], 'L')].sort()).toEqual(['L', 'M', 'N', 'S']);
  });
});

describe('relist', () => {
  test('a change while someone was open reads the list again, as many as were loaded; none, no read', () => {
    expect(relist(true, 60)).toEqual({ reread: true, limit: 60 });
    expect(relist(true, 3)).toEqual({ reread: true, limit: 25 });
    expect(relist(false, 60)).toEqual({ reread: false, limit: 25 });
  });
});

// Admin → Roles (owner 2026-12-14; cluster-notebook #475).
describe('accountFilterOptions', () => {
  test('All, Has account, No account (#673: invitations have their own filter)', () => {
    expect(accountFilterOptions()).toEqual([
      { key: 'all', label: 'All accounts' }, { key: 'HAS_ACCOUNT', label: 'Has account' }, { key: 'NO_ACCOUNT', label: 'No account' },
    ]);
  });
});

describe('invitationFilterOptions (#673, Q314)', () => {
  test('All, Pending, Expired, Deferred, None', () => {
    expect(invitationFilterOptions()).toEqual([
      { key: 'all', label: 'All invitations' }, { key: 'PENDING', label: 'Pending' }, { key: 'EXPIRED', label: 'Expired' },
      { key: 'DEFERRED', label: 'Deferred' }, { key: 'NONE', label: 'None' },
    ]);
  });
});

describe('listParams', () => {
  const base = { cluster: 'Testville', query: '', role: 'all', place: 'all', account: 'all', invitation: 'all' };
  test('with no search, only people with a role, an account or an invitation', () => {
    expect(listParams(base).toString()).toBe('cluster=Testville&involved=1');
    // "No account" with no search still lists only those with a role or a past invitation (as No account yet did).
    expect(listParams({ ...base, account: 'NO_ACCOUNT' }).toString()).toBe('cluster=Testville&involved=1&accountState=NO_ACCOUNT');
  });
  test('Any role with access and one invitation state (#673): who could be invited', () => {
    expect(listParams({ ...base, role: 'access', account: 'NO_ACCOUNT', invitation: 'NONE' }).toString())
      .toBe('cluster=Testville&anyAccessRole=1&involved=1&accountState=NO_ACCOUNT&invitationState=NONE');
  });
  test('a search reaches everyone (and their emails); the filters and the page go with it', () => {
    expect(listParams({ ...base, query: 'ada@' }).toString()).toBe('cluster=Testville&search=ada%40');
    expect(listParams({ ...base, query: 'ana', role: 'none', place: 'L1', account: 'HAS_ACCOUNT' }, 'c2').toString())
      .toBe('cluster=Testville&search=ana&noRole=1&placeId=L1&accountState=HAS_ACCOUNT&after=c2');
  });
});
