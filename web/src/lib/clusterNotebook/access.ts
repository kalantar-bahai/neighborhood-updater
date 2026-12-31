import { request } from './request';
import { PERSON_NAME_SELECTION, type PersonName } from './types';

// Confirmed with cluster-notebook 2026-12-31 (their #810, names final; na #673, Q314). accessRoles also lists ABM, RIC and
// Administrator. canInvite stays true while DEFERRED (inviting clears the mark); accessRemovedAt set means hasAccount false.
// accessRoles: the role keys that grant access (sign-in). personAccess: one person's account and invitation in a
// cluster, for an Administrator, the cluster's CSO, or anyone who could grant one of the person's current roles there;
// null for anyone else. No email. setInvitationDeferred: the "invite later" mark; any new invitation clears it;
// refused with ALREADY_HAS_ACCESS or INVITATION_PENDING.
export const INVITATION_STATES = ['PENDING', 'EXPIRED', 'DEFERRED', 'NONE'] as const;
export type InvitationState = typeof INVITATION_STATES[number];
// deferredBy: who deferred it (a person), when recorded.
export interface InvitationDeferral { deferredAt: string; deferredBy: PersonName | null }
export interface PersonAccess {
  hasAccount: boolean; accessRemovedAt: string | null; invitationState: InvitationState; invitationExpiresAt: string | null;
  invitationId: string | null; deferral: InvitationDeferral | null; canInvite: boolean; canDefer: boolean;
}
export const PERSON_ACCESS_SELECTION = `hasAccount accessRemovedAt invitationState invitationExpiresAt invitationId deferral { deferredAt deferredBy { ${PERSON_NAME_SELECTION} } } canInvite canDefer`;

export async function getAccessRoles(): Promise<string[]> {
  return (await request<{ accessRoles: string[] }>('query AccessRoles { accessRoles }', {})).accessRoles;
}

export async function getPersonAccess(individualId: string, clusterName: string): Promise<PersonAccess | null> {
  const query = `query PersonAccess($individualId: String!, $clusterName: String!) {
    personAccess(individualId: $individualId, clusterName: $clusterName) { ${PERSON_ACCESS_SELECTION} }
  }`;
  return (await request<{ personAccess: PersonAccess | null }>(query, { individualId, clusterName })).personAccess;
}

export async function setInvitationDeferred(individualId: string, clusterName: string, deferred: boolean): Promise<InvitationDeferral | null> {
  const mutation = `mutation SetInvitationDeferred($individualId: String!, $clusterName: String!, $deferred: Boolean!) {
    setInvitationDeferred(individualId: $individualId, clusterName: $clusterName, deferred: $deferred) { deferredAt deferredBy { ${PERSON_NAME_SELECTION} } }
  }`;
  return (await request<{ setInvitationDeferred: InvitationDeferral | null }>(mutation, { individualId, clusterName, deferred })).setInvitationDeferred;
}
