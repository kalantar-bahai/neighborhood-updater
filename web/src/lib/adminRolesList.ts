import type { AdminPlace, RoleHolding } from './clusterNotebook';
import { ITEM_ROLES } from './itemDefinitions';
import { roleLabel } from './people';
import { placeTree } from './admin';

// Admin → Roles list (owner, 2026-12-12): the filters over the cluster's people and what each row says.

// A role's words: the People card's labels (Accompanying, Contact…), then the cluster roles' (ATC collaborator…), else
// the key as it is.
export function anyRoleLabel(role: string): string {
  const own = roleLabel(role).label;
  return own !== role ? own : ITEM_ROLES.find(r => r.role === role)?.label ?? role;
}

// Role: All, each role held in the cluster (roleKeys, as cluster-notebook sorts them), No role.
export function roleFilterOptions(roleKeys: string[]): { key: string; label: string }[] {
  return [{ key: 'all', label: 'All roles' }, ...roleKeys.map(k => ({ key: k, label: anyRoleLabel(k) })), { key: 'none', label: 'No role' }];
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

// A row's second line: each role with where it's held ("Accompanying at Maple Court"), two of them, then "+N".
export function rolesLine(roles: RoleHolding[], max = 2): string {
  const words = roles.map(h => (h.entity ? `${anyRoleLabel(h.role)} at ${h.entity.name}` : anyRoleLabel(h.role)));
  return [...words.slice(0, max), ...(words.length > max ? [`+${words.length - max}`] : [])].join(' · ');
}
