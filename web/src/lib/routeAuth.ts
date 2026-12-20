import type { SpaceOwner } from './participation';
import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getNucleusPermissions, type PermissionSet } from './access';
import { clusterNotebookErrorResponse } from './clusterNotebookError';

// Gates for the non-admin API routes (/api/admin uses requireAdmin in adminAccess.ts).

// 401 without a Clerk user, else null. Call it first, before reading or validating the request.
export async function requireSignedIn(): Promise<NextResponse | null> {
  const { userId } = await auth();
  return userId ? null : NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
}

const GRANTS = {
  read: (p: PermissionSet) => p.canRead,
  write: (p: PermissionSet) => p.canWrite,
  delete: (p: PermissionSet) => p.canDelete,
  assignRoles: (p: PermissionSet) => p.canAssignRoles,
  // Checked on the cluster, not on a nucleus.
  createNucleus: (p: PermissionSet) => p.createableEntityTypes.includes('nucleus'),
};

export type Requirement = keyof typeof GRANTS;

// Runs `handler` only when the caller holds `required` on the named entity; otherwise 403. Failures from
// the permission lookup and from the handler both go through clusterNotebookErrorResponse with `errors`.
// The same for something of a nucleus or of a place (#496). Who may do what at a place is cluster-notebook's own rule,
// which canRead and canWrite don't tell, so its answer or refusal decides.
export async function withOwnerPermission(
  owner: SpaceOwner,
  required: Requirement,
  handler: () => Promise<NextResponse>,
  options: { errors?: Parameters<typeof clusterNotebookErrorResponse>[1] } = {},
): Promise<NextResponse> {
  if ('nucleus' in owner) return withPermission(owner.nucleus, required, handler, options);
  try {
    return await handler();
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, options.errors);
  }
}

export async function withPermission(
  entityName: string,
  required: Requirement,
  handler: (permissions: PermissionSet) => Promise<NextResponse>,
  { denied = 'Access denied', errors }: {
    denied?: string;
    errors?: Parameters<typeof clusterNotebookErrorResponse>[1];
  } = {},
): Promise<NextResponse> {
  try {
    const permissions = await getNucleusPermissions(entityName);
    if (!GRANTS[required](permissions)) return NextResponse.json({ error: denied }, { status: 403 });
    return await handler(permissions);
  } catch (e: unknown) {
    return clusterNotebookErrorResponse(e, errors);
  }
}
