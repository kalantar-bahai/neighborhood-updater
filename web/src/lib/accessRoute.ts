import type { NextResponse } from 'next/server';
import { ClusterNotebookCodedError, getPersonDetails, removeAccess } from './clusterNotebook';
import { LOGIN_NOT_DELETED_TEXT, clusterNotebookErrorResponse } from './clusterNotebookError';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

const FORBIDDEN = "You can't manage access for this person.";

// Confirmed with cluster-notebook 2026-11-24: removeAccess on yourself throws SELF_LOCKOUT. The global text is about
// ending your last admin role, which is wrong on the accounts route, so that route rewords it.
export const ACCOUNT_MESSAGES = { SELF_LOCKOUT: "You can't remove your own access." };

// Error mapping shared by the invitation and account routes: cluster-notebook's FORBIDDEN here means "not an
// Administrator and can't end all of this person's roles", and ALREADY_HAS_ACCESS needs the person's name.
// The name lookup is best-effort; without it the text falls back to "This person".
export async function accessErrorResponse(
  e: unknown, individualId?: string, messages?: Partial<Record<string, string>>,
): Promise<NextResponse> {
  let name: string | undefined;
  if (e instanceof ClusterNotebookCodedError && e.code === 'ALREADY_HAS_ACCESS') {
    try {
      const details = individualId ? await getPersonDetails(individualId, null) : null;
      name = details ? individualDisplayName(details.individual) : 'This person';
    } catch {
      name = 'This person';
    }
  }
  return clusterNotebookErrorResponse(e, { forbidden: FORBIDDEN, name, messages });
}

// Remove access (Admin → Roles). Confirmed with cluster-notebook 2026-12-03 (their #249): the account is disabled and
// saved before Clerk is asked to delete the login, so LOGIN_NOT_DELETED still means access is removed; it comes back
// as a warning, not a failure. false: the person had no enabled account, so nothing was done.
export async function removeAccessReply(individualId: string, endRoles: boolean): Promise<{ removed: boolean; warning?: string }> {
  try {
    return { removed: await removeAccess(individualId, endRoles) };
  } catch (e) {
    if (e instanceof ClusterNotebookCodedError && e.code === 'LOGIN_NOT_DELETED') return { removed: true, warning: LOGIN_NOT_DELETED_TEXT };
    throw e;
  }
}
