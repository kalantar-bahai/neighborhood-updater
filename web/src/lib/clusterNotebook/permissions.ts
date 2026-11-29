import { request } from './request';

// Confirmed live with cluster-notebook 2026-09-24. canChangeIdentity gates a
// Nucleus's Type/Stage (and rename/relocate -- `name` is now patchable, see updateNucleus) specifically -- a
// stricter tier than plain canWrite. assignableRoles lists which RECOGNIZED
// roles this caller may grant here; informal roles (protagonist/promoter/member, see INFORMAL_WORKER_TYPES) are
// always assignable whenever canAssignRoles is true, regardless of this list.
export interface PermissionSet {
  canRead: boolean;
  canWrite: boolean;
  canChangeIdentity: boolean;
  canDelete: boolean;
  canAssignRoles: boolean;
  assignableRoles: string[];
  createableEntityTypes: string[];
}

export const PERMISSION_SET_SELECTION = 'canRead canWrite canChangeIdentity canDelete canAssignRoles assignableRoles createableEntityTypes';

// Ad hoc, single-entity permission check -- works on Nucleus, Cluster, Locality,
// or Setting names (confirmed live). Null means cluster-notebook doesn't
// recognize entityName; callers normalize that themselves (see access.ts's
// getNucleusPermissions) rather than this function guessing at a default.
export async function getMyPermissions(entityName: string): Promise<PermissionSet | null> {
  const query = `
    query GetMyPermissions($entityName: String!) {
      myPermissions(entityName: $entityName) { ${PERMISSION_SET_SELECTION} }
    }
  `;
  const data = await request<{ myPermissions: PermissionSet | null }>(query, { entityName });
  return data.myPermissions;
}

// role + its real PermissionSet together, so a picker can describe what a role
// actually does ("can edit this nucleus's name/location") instead of showing a
// bare role name.
export interface RoleGrant {
  role: string;
  permissions: PermissionSet;
}

export async function getAssignableRoleDetails(entityName: string): Promise<RoleGrant[]> {
  const query = `
    query GetAssignableRoleDetails($entityName: String!) {
      assignableRoleDetails(entityName: $entityName) { role permissions { ${PERMISSION_SET_SELECTION} } }
    }
  `;
  const data = await request<{ assignableRoleDetails: RoleGrant[] | null }>(query, { entityName });
  return data.assignableRoleDetails ?? [];
}
