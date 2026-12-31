import type { AdminPlace, RoleHolding } from './clusterNotebook';
import { ITEM_ROLES } from './itemDefinitions';
import { placeTree } from './admin';
import { roleLabel } from '@kalantar-bahai/activity-ui';

// Admin → Roles list (owner, 2026-12-12; 2026-12-14): the filters over the cluster's people and what each row says.

// A role's words: the People card's labels (Accompanying, Contact…), then the cluster roles' (ATC collaborator…), else
// the key as it is.
export function anyRoleLabel(role: string): string {
  const own = roleLabel(role).label;
  return own !== role ? own : ITEM_ROLES.find(r => r.role === role)?.label ?? role;
}

// Role: All, each role held in the cluster (roleKeys, as cluster-notebook sorts them), No role.
export function roleFilterOptions(roleKeys: string[]): { key: string; label: string }[] {
  // access (#673, Q314): holds any role that grants access (cluster-notebook's anyAccessRole).
  return [{ key: 'all', label: 'All roles' }, { key: 'access', label: 'Any role with access' }, ...roleKeys.map(k => ({ key: k, label: anyRoleLabel(k) })), { key: 'none', label: 'No role' }];
}

// Place: All, then each locality with its neighborhoods (nuclei, nested ones further in) under it, in the tree's order.
// The places Admin already loads (adminPlaces); settings are left out, each nucleus covering its own.
export function placeFilterOptions(places: AdminPlace[]): { key: string; label: string }[] {
  const kept = placeTree(places, '').map(t => t.place).filter(p => p.type === 'locality' || p.type === 'nucleus');
  const keptIds = new Set(kept.map(p => p.id));
  const byId = new Map(places.map(p => [p.id, p]));
  const indent = (p: AdminPlace) => {
    let n = 0;
    for (let cur = p.parentId ? byId.get(p.parentId) : undefined; cur; cur = cur.parentId ? byId.get(cur.parentId) : undefined) if (keptIds.has(cur.id)) n++;
    return n;
  };
  return [{ key: 'all', label: 'All places' }, ...kept.map(p => ({ key: p.id, label: `${' '.repeat(indent(p))}${p.name}` }))];
}

// A row's second line: each role with where it's held ("Accompanying at Maple Court"), two of them, and how many more
// (shown apart, so a long name never hides it). The reason they match comes first: with a role filter that role, with
// a place filter one held there (review of #416).
export function rolesLine(roles: RoleHolding[], first: { role?: string; places?: Set<string> } = {}, max = 2): { text: string; more: number } {
  const score = (h: RoleHolding) => (first.role && h.role === first.role ? 2 : 0) + (first.places && h.entity && first.places.has(h.entity.id) ? 1 : 0);
  const ordered = roles.map((h, i) => ({ h, i })).sort((a, b) => score(b.h) - score(a.h) || a.i - b.i).map(x => x.h);
  const words = ordered.map(h => (h.entity ? `${anyRoleLabel(h.role)} at ${h.entity.name}` : anyRoleLabel(h.role)));
  return { text: words.slice(0, max).join(' · '), more: Math.max(0, words.length - max) };
}

// A place and every place under it (for "held there", as cluster-notebook's place filter counts).
export function placesUnder(places: AdminPlace[], id: string): Set<string> {
  const out = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const p of places) if (p.parentId && out.has(p.parentId) && !out.has(p.id)) { out.add(p.id); grew = true; }
  }
  return out;
}

// Back from a person: when something changed while they were open, read the list again (filters and search kept), as
// many as were loaded (at least a page), so the scroll position can be restored; otherwise don't (review of #416).
export const LIST_PAGE = 25;
export function relist(changed: boolean, loaded: number): { reread: boolean; limit: number } {
  return { reread: changed, limit: changed ? Math.max(LIST_PAGE, loaded) : LIST_PAGE };
}

// Account (cluster-notebook #475): All, then each state, the same meanings as the row icons.
export function accountFilterOptions(): { key: string; label: string }[] {
  // #673: invitations have their own filter (Invited became Invitation → Pending).
  return [{ key: 'all', label: 'All accounts' }, { key: 'HAS_ACCOUNT', label: 'Has account' }, { key: 'NO_ACCOUNT', label: 'No account' }];
}

// Invitation (#673, Q314; cluster-notebook #810's invitationState). "All invitations": the selects have no visible label.
export function invitationFilterOptions(): { key: string; label: string }[] {
  return [{ key: 'all', label: 'All invitations' }, { key: 'PENDING', label: 'Pending' }, { key: 'EXPIRED', label: 'Expired' }, { key: 'DEFERRED', label: 'Deferred' }, { key: 'NONE', label: 'None' }];
}

// The list's request: name or email, role, place, account state; with no search only people with a role, an account
// or an invitation (involved). A search reaches everyone.
export function listParams(f: { cluster: string; query: string; role: string; place: string; account: string; invitation: string }, after?: string | null): URLSearchParams {
  const q = new URLSearchParams({ cluster: f.cluster });
  if (f.query) q.set('search', f.query);
  if (f.role === 'none') q.set('noRole', '1'); else if (f.role === 'access') q.set('anyAccessRole', '1'); else if (f.role !== 'all') q.set('role', f.role);
  if (f.place !== 'all') q.set('placeId', f.place);
  if (!f.query) q.set('involved', '1');
  if (f.account !== 'all') q.set('accountState', f.account);
  if (f.invitation !== 'all') q.set('invitationState', f.invitation);
  if (after) q.set('after', after);
  return q;
}
