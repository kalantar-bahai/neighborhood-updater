import { formatDate } from '@kalantar-bahai/activity-ui';
import { anyRoleLabel } from './adminRolesList';
import type { PersonAccess } from './clusterNotebook';

// The invite step after a role is given (#673, owner Q314; cluster-notebook #810). grantsAccess: the role is in
// cluster-notebook's accessRoles (never a list of our own). 'offer': the step (Invite, Defer); 'deferred': the grey
// "invitation deferred <date> · Invite" line (coordinator Q2: not the step again); null: nothing. An unreadable person
// (access null), an account, a pending invitation or no right to invite show nothing.
export type InviteStepView = 'offer' | 'deferred' | null;
export function inviteStepView(access: PersonAccess | null, grantsAccess: boolean): InviteStepView {
  if (!grantsAccess || !access || access.hasAccount || !access.canInvite) return null;
  if (access.invitationState === 'DEFERRED') return 'deferred';
  return access.invitationState === 'NONE' || access.invitationState === 'EXPIRED' ? 'offer' : null;
}

// "Accompanying: invite Jane to sign in?" (Q3: the step names the role, as it may sit under a whole list).
export function inviteHeading(role: string, firstName: string): string {
  return `${anyRoleLabel(role)}: invite ${firstName} to sign in?`;
}

export function deferredLine(deferredAt: string): string {
  return `invitation deferred ${formatDate(deferredAt.slice(0, 10))}`;
}
