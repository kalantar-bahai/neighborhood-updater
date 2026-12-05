// Roles a nucleus's Manage access card leaves out, because they are assigned somewhere else:
// - accompanier, contact and abm-assistant have their own places on the nucleus page (Overview and Identity cards);
//   showing them here too would make the same assignment reachable two confusing ways (2026-09-24, the owner).
// - LSA belongs to a locality, not a nucleus; until a locality page exists it is assigned from Admin > Roles
//   (Q92, the owner, 2026-12-05).
export const MANAGE_ACCESS_EXCLUDED_ROLES = ['accompanier', 'contact', 'abm-assistant', 'LSA'];

export function manageAccessRoles(assignable: string[]): string[] {
  return assignable.filter(role => !MANAGE_ACCESS_EXCLUDED_ROLES.includes(role));
}
