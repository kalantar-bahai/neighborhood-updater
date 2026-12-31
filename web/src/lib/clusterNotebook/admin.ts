import { PERSON_ACCESS_SELECTION, type InvitationState, type PersonAccess } from './access';
import { request } from './request';
import { PERSON_SUMMARY_SELECTION } from './types';
import type { PersonSummary } from './types';
import { CONTACT_HOUSEHOLD_SELECTION, HOUSEHOLD_PERSON_SELECTION } from './households';
import type { ContactHousehold } from './households';
import type { Household } from './households';
import type { AgeCategory, PersonHide } from './people';
import { PERMISSION_SET_SELECTION } from './permissions';
import type { RoleGrant } from './permissions';
import { LOG_PAGE } from '../admin';
import { ARCHIVE_EFFECTS_SELECTION, ARCHIVE_SELECTION, type ArchiveEffects, type ArchivedIn, type PersonArchive } from './archive';

// ---- Admin page (Phase 1) ----

export interface AdminCluster { id: string; name: string }

// Confirmed with cluster-notebook 2026-11-24: every cluster for an Administrator; for a CSO, the clusters at or
// below each current CSO role. Empty means no Admin link. Cheap enough for every home-page load.
export async function getAdminClusters(): Promise<AdminCluster[]> {
  const data = await request<{ adminClusters: AdminCluster[] }>(`query GetAdminClusters { adminClusters { id name } }`, {});
  return data.adminClusters;
}

// Confirmed with cluster-notebook 2026-12-30 (#791/#792): the worker's SRP searches today (UTC day) against its daily
// figure for background work. Null before the worker's first login of the day; Administrators and CSOs only.
export interface SrpSearchBudget { day: string; searches: number; perDay: number; left: number }
export async function getSrpSearchBudget(): Promise<SrpSearchBudget | null> {
  const data = await request<{ srpSearchBudget: SrpSearchBudget | null }>(`query SrpSearchBudget { srpSearchBudget { day searches perDay left } }`, {});
  return data.srpSearchBudget;
}

export interface AdminPerson {
  // household: selected only by getPeopleNotInSrp, to pick a new contact before archiving (owner's Q172).
  // archivedAt / archivedIn: selected only by searchPeople with includeArchived (cluster-notebook #412; merge page, #364).
  individual: PersonSummary & { household?: ContactHousehold | null; archivedAt?: string | null; archivedIn?: ArchivedIn | null }; ageCategory: AgeCategory | null; placePath: string[]; hasAccess: boolean;
  // Confirmed with cluster-notebook 2026-11-24: the person's pending invitation, if any. Selected only by this admin search.
  pendingInvitation: { id: string; expiresAt: string } | null;
  // Confirmed with cluster-notebook 2026-12-01 (their #163): selected only by searchPeople, for the finder's second line
  // (#201); null unless the caller may edit that person.
  address?: string | null;
  // When the account was disabled (null if enabled or never had one): set by Admin → Roles for its invite form (accessPerson).
  accessRemovedAt?: string | null;
  // Confirmed with cluster-notebook 2026-11-25: selected only by getPeopleNotInSrp. createdAt is from the audit log
  // (null before auditing began); createdBy is null for the SRP sync, scripts, or before auditing.
  createdAt?: string | null;
  createdBy?: PersonSummary | null;
  // Confirmed with cluster-notebook 2026-12-04 (their #251): selected only by getPeopleNotInSrp (a few queries per
  // row). srpStatusReason is ON_ITS_WAY_TO_SRP or MAY_BE_IN_SRP for SCHEDULED, else null. deleteRefusal is null when
  // this caller may delete them now, else the code deletePerson would refuse with (FORBIDDEN without permission).
  srpStatus?: SrpPersonStatus;
  srpStatusReason?: string | null;
  deleteRefusal?: string | null;
}

export type SrpPersonStatus = 'IN_SRP' | 'SCHEDULED' | 'NOT_GOING';

const ADMIN_PERSON_REST = 'ageCategory placePath hasAccess pendingInvitation { id expiresAt }';
const ADMIN_PERSON_SELECTION = `individual { ${PERSON_SUMMARY_SELECTION} } ${ADMIN_PERSON_REST}`;

// Confirmed with cluster-notebook 2026-11-24: allowed for an Administrator or a CSO of the cluster. Names repeat,
// so every result carries ageCategory and placePath; later calls use the person's id.
// includeArchived (cluster-notebook #396, #412): archived people of the cluster too, each with archivedAt and archivedIn.
export async function searchPeople(clusterName: string, search: string, limit = 20, includeArchived = false): Promise<AdminPerson[]> {
  const query = includeArchived ? `
    query SearchPeople($clusterName: String!, $search: String!, $limit: Int, $includeArchived: Boolean) {
      searchPeople(clusterName: $clusterName, search: $search, limit: $limit, includeArchived: $includeArchived) {
        individual { ${PERSON_SUMMARY_SELECTION} archivedAt archivedIn } ${ADMIN_PERSON_REST} address
      }
    }
  ` : `
    query SearchPeople($clusterName: String!, $search: String!, $limit: Int) {
      searchPeople(clusterName: $clusterName, search: $search, limit: $limit) {
        ${ADMIN_PERSON_SELECTION} address
      }
    }
  `;
  const data = await request<{ searchPeople: AdminPerson[] }>(query, { clusterName, search, limit, ...(includeArchived ? { includeArchived } : {}) });
  return data.searchPeople;
}

// Confirmed with cluster-notebook 2026-11-25: people placed in the cluster with no SRP link (holding a role there
// doesn't count), ordered by family name, first name, id. Same admin gate as hiddenPeople; unknown cluster is [].
export async function getPeopleNotInSrp(clusterName: string): Promise<AdminPerson[]> {
  const query = `
    query GetPeopleNotInSrp($clusterName: String!) {
      peopleNotInSrp(clusterName: $clusterName) {
        individual { ${PERSON_SUMMARY_SELECTION} ${CONTACT_HOUSEHOLD_SELECTION} } ${ADMIN_PERSON_REST} createdAt createdBy { ${PERSON_SUMMARY_SELECTION} } srpStatus srpStatusReason deleteRefusal
      }
    }
  `;
  const data = await request<{ peopleNotInSrp: AdminPerson[] }>(query, { clusterName });
  return data.peopleNotInSrp;
}

// Confirmed with cluster-notebook 2026-12-04 (their #251): an Administrator, or the CSO of the person's cluster, may
// delete someone SRP will never have. It removes their roles, hides, items, contacts, cautions, space-record entries
// and past invitations; a contact elsewhere that links to them keeps its name. The change log keeps their history.
export async function deletePerson(individualId: string): Promise<boolean> {
  const mutation = `mutation DeletePerson($individualId: String!) { deletePerson(individualId: $individualId) }`;
  const data = await request<{ deletePerson: boolean }>(mutation, { individualId });
  return data.deletePerson;
}

// Confirmed with cluster-notebook 2026-11-25: `changes` is { field: { old, new } } (create: old null; delete: new null;
// update: changed fields only). actor is null for the SRP sync, scripts, anything not done by a signed-in person.
export interface LogEntry { id: string; occurredAt: string; actor: (PersonSummary & { archivedAt?: string | null }) | null; mutation: string | null; entityType: string; entityId: string; changeType: string;
  changes: Record<string, { old: unknown; new: unknown }>;
  // Confirmed with cluster-notebook 2026-11-25: the place, person, invitation or account name (or a role/hide
  // description); null if the row is gone. The Log card's headline uses it.
  entityName?: string | null;
  // Members of a nucleus: why the change was made (null if none given), and id -> display
  // name for the ids that appear in `changes`.
  reason: string | null;
  names: Record<string, string> }

// Confirmed with cluster-notebook 2026-11-25: newest first (occurredAt desc, id desc). Keyset: strictly older than
// (before, beforeId), which are the last row's occurredAt and id. limit 1..500; beforeId without before is BAD_INPUT.
// Same admin gate as hiddenPeople; unknown cluster is []. `changes` is a JSON scalar: no subselection.
export async function getChangeLog(clusterName: string, page?: { before: string; beforeId: string }): Promise<LogEntry[]> {
  const query = `
    query GetChangeLog($clusterName: String!, $limit: Int!, $before: DateTime, $beforeId: String) {
      changeLog(clusterName: $clusterName, limit: $limit, before: $before, beforeId: $beforeId) {
        id occurredAt actor { ${PERSON_SUMMARY_SELECTION} archivedAt } mutation entityType entityId changeType changes entityName reason names
      }
    }
  `;
  const variables: Record<string, unknown> = { clusterName, limit: LOG_PAGE };
  if (page) { variables.before = page.before; variables.beforeId = page.beforeId; }
  const data = await request<{ changeLog: LogEntry[] }>(query, variables);
  return data.changeLog;
}

interface AdminLocation { id: string; name: string; type: string }
export interface RoleHolding { id: string; role: string; entity: AdminLocation | null; start: string | null }

// Confirmed with cluster-notebook 2026-11-24: the roles the caller may see. `entity` is null for Administrator.
export async function getIndividualRoles(individualId: string): Promise<RoleHolding[]> {
  const query = `
    query GetIndividualRoles($individualId: String!) {
      individualRoles(individualId: $individualId) { id role entity { id name type } start }
    }
  `;
  const data = await request<{ individualRoles: RoleHolding[] }>(query, { individualId });
  return data.individualRoles;
}

// inSrp: a nucleus SRP has (asked of cluster-notebook 2026-12-03 for #257: an activity links only to a nucleus SRP lacks).
export interface AdminPlace { id: string; name: string; type: 'cluster' | 'locality' | 'setting' | 'nucleus'; parentId: string | null; parentName: string | null; inSrp: boolean | null }

// Confirmed with cluster-notebook 2026-11-24: the cluster and every locality, setting and live nucleus under it,
// parents first. Names such as "Locality B" repeat, so places are chosen by id.
export async function getAdminPlaces(clusterName: string): Promise<AdminPlace[]> {
  const query = `
    query GetAdminPlaces($clusterName: String!) {
      adminPlaces(clusterName: $clusterName) { id name type parentId parentName inSrp }
    }
  `;
  const data = await request<{ adminPlaces: AdminPlace[] }>(query, { clusterName });
  return data.adminPlaces;
}

// Confirmed with cluster-notebook 2026-11-24: exactly grantRole's gate, so the picker offers only roles that will succeed.
export async function getAssignableRolesAt(entityId: string): Promise<RoleGrant[]> {
  const query = `
    query GetAssignableRolesAt($entityId: String!) {
      assignableRolesAt(entityId: $entityId) { role permissions { ${PERMISSION_SET_SELECTION} } }
    }
  `;
  const data = await request<{ assignableRolesAt: RoleGrant[] }>(query, { entityId });
  return data.assignableRolesAt;
}

// Confirmed with cluster-notebook 2026-11-24: gated like assignableRoles; granting a role already held is unchanged.
export async function grantRole(individualId: string, role: string, entityId: string): Promise<RoleHolding> {
  const mutation = `
    mutation GrantRole($individualId: String!, $role: String!, $entityId: String!) {
      grantRole(individualId: $individualId, role: $role, entityId: $entityId) { id role entity { id name type } start }
    }
  `;
  const data = await request<{ grantRole: RoleHolding }>(mutation, { individualId, role, entityId });
  return data.grantRole;
}

// Confirmed with cluster-notebook 2026-11-24: SELF_LOCKOUT when ending the caller's own last role that gives
// admin standing over a cluster (last Administrator, or last CSO covering it).
export async function endRole(roleId: string): Promise<boolean> {
  const mutation = `
    mutation EndRole($roleId: String!) {
      endRole(roleId: $roleId)
    }
  `;
  const data = await request<{ endRole: boolean }>(mutation, { roleId });
  return data.endRole;
}

export interface HiddenPerson {
  individual: PersonSummary & { household?: Household | null }; nucleusName: string; roles: string[]; isResident: boolean; hide: PersonHide;
  // Confirmed with cluster-notebook 2026-12-11 (their #406, our #362): the same rules as on PersonDetails.
  canArchive?: boolean; archive?: PersonArchive | null; archiveEffects?: ArchiveEffects | null;
}

// Confirmed with cluster-notebook 2026-11-24: an Administrator or a CSO of the cluster can read, unhide and
// move anyone hidden in it (they inherit WRITE down from the cluster).
export async function getHiddenPeople(clusterName: string): Promise<HiddenPerson[]> {
  const query = `
    query GetHiddenPeople($clusterName: String!) {
      hiddenPeople(clusterName: $clusterName) {
        individual { ${HOUSEHOLD_PERSON_SELECTION} } nucleusName roles isResident hide { hiddenAt reason hiddenBy { ${PERSON_SUMMARY_SELECTION} } }
        canArchive archive { ${ARCHIVE_SELECTION} } archiveEffects { ${ARCHIVE_EFFECTS_SELECTION} }
      }
    }
  `;
  const data = await request<{ hiddenPeople: HiddenPerson[] }>(query, { clusterName });
  return data.hiddenPeople;
}

// ---- Admin page (Phase 2): invitations and accounts ----

// Confirmed with cluster-notebook 2026-11-24: the caller as a person; null when they have no Individual record.
export async function getMe(): Promise<PersonSummary | null> {
  const data = await request<{ me: PersonSummary | null }>(`query GetMe { me { ${PERSON_SUMMARY_SELECTION} } }`, {});
  return data.me;
}

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';
export interface Invitation {
  id: string; individual: PersonSummary; email: string; role: string | null; entity: AdminLocation | null;
  status: InvitationStatus; invitedBy: PersonSummary | null; createdAt: string; expiresAt: string;
  acceptedAt: string | null; replacedBy: string | null;
}
export interface AccountInfo {
  individual: PersonSummary; email: string | null; createdAt: string | null;
  lastSeenAt: string | null; disabledAt: string | null;
}

const INVITATION_SELECTION = `id individual { ${PERSON_SUMMARY_SELECTION} } email role entity { id name type } status invitedBy { ${PERSON_SUMMARY_SELECTION} } createdAt expiresAt acceptedAt replacedBy`;

// Confirmed with cluster-notebook 2026-11-24: cluster-notebook owns invitations end to end (permission, Clerk, record,
// link at first sign-in). role/entityId may be null (access only); replaceExisting re-invites someone who already
// has a login. Needs an Administrator, or a caller able to end every current role the person holds.
export async function inviteIndividual(input: {
  individualId: string; email: string; role: string | null; entityId: string | null; expiresInDays: number; replaceExisting: boolean;
}): Promise<Invitation> {
  const mutation = `
    mutation InviteIndividual($individualId: String!, $email: String!, $role: String, $entityId: String, $expiresInDays: Int!, $replaceExisting: Boolean!) {
      inviteIndividual(individualId: $individualId, email: $email, role: $role, entityId: $entityId, expiresInDays: $expiresInDays, replaceExisting: $replaceExisting) { ${INVITATION_SELECTION} }
    }
  `;
  const data = await request<{ inviteIndividual: Invitation }>(mutation, input);
  return data.inviteIndividual;
}

export async function resendInvitation(id: string): Promise<Invitation> {
  const mutation = `mutation ResendInvitation($id: String!) { resendInvitation(id: $id) { ${INVITATION_SELECTION} } }`;
  const data = await request<{ resendInvitation: Invitation }>(mutation, { id });
  return data.resendInvitation;
}

export async function revokeInvitation(id: string): Promise<Invitation> {
  const mutation = `mutation RevokeInvitation($id: String!) { revokeInvitation(id: $id) { ${INVITATION_SELECTION} } }`;
  const data = await request<{ revokeInvitation: Invitation }>(mutation, { id });
  return data.revokeInvitation;
}

// Confirmed with cluster-notebook 2026-11-24: removeAccess disables the login (endRoles also ends their roles).
// Since 2026-12-03 (their #249) it also deletes the login in Clerk; restoreAccess is gone from this app (invite again).
export async function removeAccess(individualId: string, endRoles: boolean): Promise<boolean> {
  const mutation = `
    mutation RemoveAccess($individualId: String!, $endRoles: Boolean!) {
      removeAccess(individualId: $individualId, endRoles: $endRoles)
    }
  `;
  const data = await request<{ removeAccess: boolean }>(mutation, { individualId, endRoles });
  return data.removeAccess;
}

// Every invitation in the cluster, of any status (Admin → Roles picks the one each row acts on).
export async function getInvitations(clusterName: string): Promise<Invitation[]> {
  const query = `
    query GetInvitations($clusterName: String!) {
      invitations(clusterName: $clusterName) { ${INVITATION_SELECTION} }
    }
  `;
  const data = await request<{ invitations: Invitation[] }>(query, { clusterName });
  return data.invitations;
}

export async function getAccounts(clusterName: string): Promise<AccountInfo[]> {
  const query = `
    query GetAccounts($clusterName: String!) {
      accounts(clusterName: $clusterName) { individual { ${PERSON_SUMMARY_SELECTION} } email createdAt lastSeenAt disabledAt }
    }
  `;
  const data = await request<{ accounts: AccountInfo[] }>(query, { clusterName });
  return data.accounts;
}

// Confirmed with cluster-notebook 2026-12-03 (their #237): how current our copy of SRP is, per locality the caller
// administers (empty for anyone else). Names, not ids: reads are keyed by SRP's names. Times are ISO strings or null;
// lastStatus is "done", "failed" or "abandoned"; openStatus "pending", "running" or "paused" (pausedReason then set);
// lastRequestedBy "schedule" or the person's note. Sorted by cluster, then locality.
export interface LocalityRead {
  cluster: string; locality: string;
  lastFinishedAt: string | null; lastStatus: string | null; lastDoneAt: string | null; lastFullRostersAt: string | null;
  lastRequestedBy: string | null; openStatus: string | null; pausedReason: string | null;
  // Confirmed with cluster-notebook 2026-12-05 (#289): the open read's id (for Resume/Abandon), when it was asked for,
  // and when the worker took it up (null while it waits, e.g. while the worker is suspended).
  openRequestId: string | null; openRequestedAt: string | null; openStartedAt: string | null;
  // Not read from lastReads: openRead sets it from the locality's open request (#554), so a paused row says what it holds.
  holdsAllReads?: boolean;
  // Confirmed with cluster-notebook 2026-12-06 (their #312): when this locality's rosters were last read (the finish of
  // the latest read whose rosters part completed); null if never. lastDoneAt is later when a read skipped rosters.
  lastRostersReadAt: string | null;
}

export async function getLastReads(): Promise<LocalityRead[]> {
  const query = `query LastReads {
    lastReads { cluster locality lastFinishedAt lastStatus lastDoneAt lastFullRostersAt lastRostersReadAt lastRequestedBy openStatus pausedReason openRequestId openRequestedAt openStartedAt }
  }`;
  return (await request<{ lastReads: LocalityRead[] }>(query, {})).lastReads;
}

// Confirmed with cluster-notebook 2026-12-05 (their #289, for #311): reads of SRP asked for from the Admin page, a
// stopgap before timed reads (Q77). Administrator only: a CSO gets FORBIDDEN on the mutations and an empty list.
// `locality` is the locality's name, as in lastReads; the cluster is the worker's own. status is pending, running,
// paused (pausedReason), done, failed (error) or abandoned. requestedBy is "schedule", "worker-cli" or the asker's
// name. parts are in order (focus-neighbourhoods ... individuals, then activity-rosters or activity-rosters-full);
// progress is the parts done over all of them, currentPart the one being read (null when all done).
// Refusals: READ_OPEN (a read of the locality is already pending, running or paused), UNKNOWN_LOCALITY,
// NOT_PAUSED (resume: unless paused or failed; abandon: unless paused or pending), NOT_FOUND.
// Confirmed with cluster-notebook 2026-12-19 (their #511): pending always means never started, startedAt null; a resumed
// read goes straight back to running. Abandoned with startedAt null: cancelled before it started.
// Confirmed with cluster-notebook 2026-12-06 (their #302, for #317): sendingChangesSince is set on the read the worker
// steps next while it sends queued changes first, from login until that read's step starts (or the pass ends). Null
// unless pending or running; a running read gets it at the start of each later pass.
// leftOut: records this part left out, each once; null for the rosters part and for reads made before it was counted
// (cluster-notebook #520, confirmed 2026-12-19).
export interface SrpReadPart { name: string; done: boolean; leftOut?: number | null }
// Localities by name. updated: held already, with a name or SRP values that changed (clusterUpdated: the cluster's own,
// not counted there). notInSrp: held, but no longer listed by SRP; nothing is done to them. skipped: left
// alone for a person to look at (a name clash, listed twice, or renamed in a way that can't be followed).
export interface ClusterRead { added: string[]; updated: string[]; clusterUpdated: boolean; notInSrp: string[]; skipped: string[] }
export interface SrpReadRequest {
  id: string; cluster: string; locality: string; fullRosters: boolean; status: string;
  pausedReason: string | null; error: string | null;
  requestedAt: string; startedAt: string | null; finishedAt: string | null; requestedBy: string | null;
  currentPart: string | null; parts: SrpReadPart[];
  sendingChangesSince?: string | null;
  // Confirmed with cluster-notebook 2026-12-18 (their #499, for #468): what kind of request it is. A COUNT and a
  // LOCALITY_IMPORT (a read of the cluster itself; its locality is a label, not a place) have no parts.
  // what (their #500): what was asked for; null unless a READ whose parts are one of the choices. fullRosters: every
  // roster, not only those SRP shows as modified since the last time (the schedule does it weekly).
  kind?: 'READ' | 'COUNT' | 'LOCALITY_IMPORT' | 'SCOPED'; what?: SrpReadWhat | null;
  // What a read of the cluster changed; null until it is done, and for every other kind.
  clusterRead?: ClusterRead | null;
  // Confirmed with cluster-notebook 2026-12-23 (their #596/#601, for #554): groupId, the cluster read (SrpReadGroup) it
  // belongs to, or null. holdsAllReads: true when its stop holds every read (O044); false when only it waits.
  groupId?: string | null; holdsAllReads?: boolean;
}

// Confirmed with cluster-notebook 2026-12-23 (their #596/#601, for #554): one read of every locality of a cluster,
// Administrators only. requests: one per locality filed, oldest first. skipped: those left out, with why. counts: its
// requests by status. done: none pending, running or paused. Resume and abandon stay per request. Refusals: FORBIDDEN,
// CLUSTER_NOT_SERVED, NOTHING_TO_READ (every locality skipped). EVERYTHING is a full read (fullRosters), as for one.
export type SrpSkipReason = 'REQUEST_OPEN' | 'NOT_READABLE' | 'HAND_MADE_PLACES' | 'EARLIER_PART_NEVER_READ';
export interface SrpReadGroup {
  id: string; requestedAt: string; requestedBy: string | null; what: SrpReadWhat; fullRosters: boolean;
  requests: SrpReadRequest[]; skipped: { locality: string; reason: SrpSkipReason }[];
  counts: { pending: number; running: number; paused: number; failed: number; done: number; abandoned: number }; done: boolean;
}
const SRP_READ_REQUEST = 'id cluster locality fullRosters status pausedReason error requestedAt startedAt finishedAt requestedBy currentPart parts { name done leftOut } sendingChangesSince kind what clusterRead { added updated clusterUpdated notInSrp skipped } groupId holdsAllReads';
const SRP_READ_GROUP = `id requestedAt requestedBy what fullRosters requests { ${SRP_READ_REQUEST} } skipped { locality reason } counts { pending running paused failed done abandoned } done`;

// Confirmed with cluster-notebook 2026-12-18 (their #499, for #468), Administrator only (an empty list for anyone else):
// every locality held in a cluster. readable: a read may be asked for. firstReadDone: neighbourhoods, people and
// activities have each been read. handMadePlaces: not empty refuses every read. lastCount: null if never counted.
// requestSrpRead also refuses EARLIER_PART_NEVER_READ (ACTIVITIES needs neighbourhoods and people read before; ROSTERS
// needs activities too) and HAND_MADE_PLACES. requestSrpCount writes nothing and takes any locality held; its result
// is the locality's lastCount (requestId).
export type SrpReadWhat = 'EVERYTHING' | 'NEIGHBOURHOODS' | 'NEIGHBOURHOODS_AND_PEOPLE' | 'ACTIVITIES' | 'ROSTERS';
export interface SrpCount {
  requestId: string; focusNeighbourhoods: string[]; people: number; untaggedPeople: number;
  childrensClasses: number; juniorYouthGroups: number; studyCircles: number;
}
export interface SrpReadLocality {
  locality: string; readable: boolean; firstReadDone: boolean; handMadePlaces: string[];
  openRequest: SrpReadRequest | null; lastCount: SrpCount | null;
}

export async function getSrpReadLocalities(cluster: string): Promise<SrpReadLocality[]> {
  const query = `query SrpReadLocalities($cluster: String) {
    srpReadLocalities(cluster: $cluster) {
      locality readable firstReadDone handMadePlaces openRequest { ${SRP_READ_REQUEST} }
      lastCount { requestId focusNeighbourhoods people untaggedPeople childrensClasses juniorYouthGroups studyCircles }
    }
  }`;
  return (await request<{ srpReadLocalities: SrpReadLocality[] }>(query, { cluster })).srpReadLocalities;
}

// Each takes the cluster by name (the one the card sits under); one the worker doesn't serve is CLUSTER_NOT_SERVED.
// #551 (confirmed with cluster-notebook 2026-12-22): "Everything" is a full read, so it reads every roster (fullRosters). Every other choice, "Participants only"
// too, reads only the rosters SRP changed since the last read.
export async function requestSrpRead(cluster: string, locality: string, what: SrpReadWhat): Promise<SrpReadRequest> {
  const query = `mutation RequestSrpRead($cluster: String!, $locality: String!, $what: SrpReadWhat!, $fullRosters: Boolean!) {
    requestSrpRead(cluster: $cluster, locality: $locality, what: $what, fullRosters: $fullRosters) { ${SRP_READ_REQUEST} }
  }`;
  const fullRosters = what === 'EVERYTHING';
  return (await request<{ requestSrpRead: SrpReadRequest }>(query, { cluster, locality, what, fullRosters })).requestSrpRead;
}

export async function requestSrpClusterRead(cluster: string, what: SrpReadWhat): Promise<SrpReadGroup> {
  const query = `mutation RequestSrpClusterRead($cluster: String!, $what: SrpReadWhat!, $fullRosters: Boolean!) {
    requestSrpClusterRead(cluster: $cluster, what: $what, fullRosters: $fullRosters) { ${SRP_READ_GROUP} }
  }`;
  return (await request<{ requestSrpClusterRead: SrpReadGroup }>(query, { cluster, what, fullRosters: what === 'EVERYTHING' })).requestSrpClusterRead;
}

// Confirmed with cluster-notebook 2026-12-23 (their #604, for #559): what requestSrpClusterRead would file, without
// filing anything; it makes its selection from the same plan. firstReads: how many of asks are a locality's first read.
// Administrators only.
export interface SrpClusterReadPlan { asks: { locality: string; firstRead: boolean }[]; firstReads: number; skipped: SrpReadGroup['skipped'] }

export async function getSrpClusterReadPlan(cluster: string, what: SrpReadWhat): Promise<SrpClusterReadPlan> {
  const query = `query SrpClusterReadPlan($cluster: String!, $what: SrpReadWhat!) {
    srpClusterReadPlan(cluster: $cluster, what: $what) { asks { locality firstRead } firstReads skipped { locality reason } }
  }`;
  return (await request<{ srpClusterReadPlan: SrpClusterReadPlan }>(query, { cluster, what })).srpClusterReadPlan;
}

// A cluster's newest cluster reads, newest first.
export async function getSrpReadGroups(cluster: string, limit: number): Promise<SrpReadGroup[]> {
  const query = `query SrpReadGroups($cluster: String!, $limit: Int!) { srpReadGroups(cluster: $cluster, limit: $limit) { ${SRP_READ_GROUP} } }`;
  return (await request<{ srpReadGroups: SrpReadGroup[] }>(query, { cluster, limit })).srpReadGroups;
}

export async function requestSrpCount(cluster: string, locality: string): Promise<SrpReadRequest> {
  const query = `mutation RequestSrpCount($cluster: String!, $locality: String!) {
    requestSrpCount(cluster: $cluster, locality: $locality) { ${SRP_READ_REQUEST} }
  }`;
  return (await request<{ requestSrpCount: SrpReadRequest }>(query, { cluster, locality })).requestSrpCount;
}

// A read of the cluster itself: brings in the localities SRP lists that aren't held yet, and updates what changed. Also
// refused with READ_OPEN while one is open; an open read of a locality doesn't refuse it.
export async function requestSrpLocalities(cluster: string): Promise<SrpReadRequest> {
  const query = `mutation RequestSrpLocalities($cluster: String!) { requestSrpLocalities(cluster: $cluster) { ${SRP_READ_REQUEST} } }`;
  return (await request<{ requestSrpLocalities: SrpReadRequest }>(query, { cluster })).requestSrpLocalities;
}

export async function resumeSrpRead(id: string): Promise<SrpReadRequest> {
  const query = `mutation ResumeSrpRead($id: String!) { resumeSrpRead(id: $id) { ${SRP_READ_REQUEST} } }`;
  return (await request<{ resumeSrpRead: SrpReadRequest }>(query, { id })).resumeSrpRead;
}

export async function abandonSrpRead(id: string): Promise<SrpReadRequest> {
  const query = `mutation AbandonSrpRead($id: String!) { abandonSrpRead(id: $id) { ${SRP_READ_REQUEST} } }`;
  return (await request<{ abandonSrpRead: SrpReadRequest }>(query, { id })).abandonSrpRead;
}

export async function getSrpReadRequests(cluster: string, limit: number): Promise<SrpReadRequest[]> {
  const query = `query SrpReadRequests($limit: Int!, $cluster: String) {
    srpReadRequests(limit: $limit, cluster: $cluster) { ${SRP_READ_REQUEST} }
  }`;
  return (await request<{ srpReadRequests: SrpReadRequest[] }>(query, { cluster, limit })).srpReadRequests;
}

// Confirmed with cluster-notebook 2026-12-03 (their #240, for #213): people whose SRP comment tag no item reads, for
// an Administrator or CSO of the cluster. `written` is the tag as in SRP, `suggested` what to write instead (null when
// there is nothing to suggest), `unknown` the parts no item knows, `nearMiss` to check first (the words may be a note),
// `place` the name of where the person is ("" if not found).
// Sorted by family name, then first name; a person can have several rows. It names people: shown, never logged or kept.
export interface ItemTagToFix {
  individualId: string; name: string; place: string; written: string; suggested: string | null; unknown: string[]; nearMiss: boolean;
}

export async function getItemTagsToFix(clusterName: string): Promise<ItemTagToFix[]> {
  const query = `query ItemTagsToFix($clusterName: String!) {
    itemTagsToFix(clusterName: $clusterName) { individualId name place written suggested unknown nearMiss }
  }`;
  return (await request<{ itemTagsToFix: ItemTagToFix[] }>(query, { clusterName })).itemTagsToFix;
}

// Confirmed with cluster-notebook 2026-12-06 (their #310, for #319, owner's Q133): people a read of SRP no longer listed
// and who weren't found elsewhere in the cluster. Administrator only (empty for anyone else). locality is the locality
// whose read missed them; place their Setting or Locality; nucleus that Setting's home nucleus. reason is
// NOT_FOUND_IN_CLUSTER today. missingSince is the first read that missed them, lastSeenAt the start of the last read
// that still listed them (null if none). roles are "role at place". refusal is APP_USER or null: Delete only when null.
// Confirmed with cluster-notebook 2026-12-19 (their #520, for #488): records reads of SRP left out that are still open, for
// an Administrator (any cluster) or a CSO (their clusters); empty for anyone else. Sorted by locality, kind, name.
// reason: a full sentence, ready to show, that depends only on the code. name: null for an activity. alike: how many
// records in SRP look the same (one entry here). possibleDuplicate: the person here with the same name.
// Confirmed with cluster-notebook 2026-12-21 (their PR #583, for #545): srpMessage is SRP's own text for the record, verbatim,
// null when SRP gave none. It can name people.
export interface SrpLeftOut {
  id: string; locality: string; kind: 'PERSON' | 'NEIGHBOURHOOD' | 'CHILDRENS_CLASS' | 'JUNIOR_YOUTH_GROUP' | 'STUDY_CIRCLE';
  name: string | null; neighbourhood: string | null; startDate: string | null; code: string; reason: string; srpMessage: string | null;
  possibleDuplicate: PersonSummary | null; alike: number;
}
export async function getSrpLeftOut(cluster: string): Promise<SrpLeftOut[]> {
  const query = `query SrpLeftOut($cluster: String) {
    srpLeftOut(cluster: $cluster) { id locality kind name neighbourhood startDate code reason srpMessage alike possibleDuplicate { ${PERSON_SUMMARY_SELECTION} } }
  }`;
  return (await request<{ srpLeftOut: SrpLeftOut[] }>(query, { cluster })).srpLeftOut;
}

// Confirmed with cluster-notebook 2026-12-19 (their #524, for #498): two people of the same name, one added here and not
// linked to SRP (here), one SRP gave us (inSrp); one person can be in several pairs, and a pair leaves the list once
// merged. sameBirthdate: null when either has none; only the year counts when either is estimated. addedAt: when inSrp
// was added here, null if not known. An Administrator sees every pair, and only they can merge.
export interface PossibleDuplicate { here: PersonSummary; inSrp: PersonSummary; sameBirthdate: boolean | null; addedAt: string | null }
export async function getPossibleDuplicates(cluster: string): Promise<PossibleDuplicate[]> {
  const query = `query PossibleDuplicates($cluster: String) {
    possibleDuplicates(cluster: $cluster) { here { ${PERSON_SUMMARY_SELECTION} } inSrp { ${PERSON_SUMMARY_SELECTION} } sameBirthdate addedAt }
  }`;
  return (await request<{ possibleDuplicates: PossibleDuplicate[] }>(query, { cluster })).possibleDuplicates;
}

export interface SrpPersonMissing {
  individualId: string; name: string; cluster: string; locality: string; place: string | null; nucleus: string | null;
  reason: string; missingSince: string; lastSeenAt: string | null; readId: string | null;
  householdSize: number | null; householdContact: boolean; roles: string[]; rosterEntries: number; hasLogin: boolean;
  refusal: string | null;
}
const SRP_PERSON_MISSING = 'individualId name cluster locality place nucleus reason missingSince lastSeenAt readId householdSize householdContact roles rosterEntries hasLogin refusal';

export async function getSrpPeopleMissing(cluster: string): Promise<SrpPersonMissing[]> {
  const query = `query SrpPeopleMissing($cluster: String) { srpPeopleMissing(cluster: $cluster) { ${SRP_PERSON_MISSING} } }`;
  return (await request<{ srpPeopleMissing: SrpPersonMissing[] }>(query, { cluster })).srpPeopleMissing;
}

// Both outcomes remove the person here; their activity-list entries stay as names. Administrator only, any cluster
// (the route checks the person is on its cluster's list). Refusals: NOT_MISSING (a newer read found them, or not
// listed), APP_USER (uses the app or has made changes here; blocks both outcomes), FORBIDDEN. Nothing remembers MOVED_OUT:
// a later read that lists them creates them afresh (new id here, same SRP id) without the old local-only data, and their
// roster entries re-link at that activity's next roster read; a same-name person here makes it POSSIBLE_DUPLICATE.
export type SrpMissingOutcome = 'DELETED' | 'MOVED_OUT';
export async function resolveSrpPersonMissing(individualId: string, outcome: SrpMissingOutcome): Promise<{ individualId: string; outcome: SrpMissingOutcome }> {
  const query = `mutation ResolveSrpPersonMissing($individualId: String!, $outcome: SrpMissingOutcome!) {
    resolveSrpPersonMissing(individualId: $individualId, outcome: $outcome) { individualId outcome }
  }`;
  return (await request<{ resolveSrpPersonMissing: { individualId: string; outcome: SrpMissingOutcome } }>(query, { individualId, outcome })).resolveSrpPersonMissing;
}

// Admin → Roles list (owner 2026-12-12; confirmed with cluster-notebook the same day, their #447). Sorted by family then
// first name; archived people left out. role: holds it at placeId or below (anywhere without one); noRole: holds none
// (not with role). placeId: any adminPlaces id; without a role, people living there or below or holding a role there.
// total: all that match; next: the cursor for "See more"; hiddenByFilters: name matches the filters leave out;
// roleKeys: the roles held in the cluster that the caller may see. Same rights as searchPeople.
// #673 (cn #810): listedFor says why the row is in the list; access is the person's account and invitation.
export type ListedReason = 'ROLE' | 'ACCOUNT' | 'ACCESS_REMOVED' | 'INVITED' | 'OLD_INVITATION' | 'DEFERRED';
export interface AdminListPerson { individual: PersonSummary; placePath: string[]; roles: RoleHolding[]; listedFor: ListedReason[]; access: PersonAccess | null }
export interface AdminPeopleListPage { people: AdminListPerson[]; total: number; next: string | null; hiddenByFilters: number; roleKeys: string[] }
// limit: a page (25) by default; more to read again as many as were loaded (1–200).
// Admin → Roles (cluster-notebook #475, live 2026-12-14). involved: only people with a current role in the cluster, an
// account (enabled or removed) or any invitation there (also someone living elsewhere who is only invited). accountState:
// HAS_ACCOUNT an enabled account; INVITED none, and a pending unexpired invitation; NO_ACCOUNT neither. search also
// matches login and invitation emails, and a non-blank search finds the invited-only too. Archived people are left out.
export const ACCOUNT_STATES = ['HAS_ACCOUNT', 'INVITED', 'NO_ACCOUNT'] as const;
export type AccountState = typeof ACCOUNT_STATES[number];
export type AdminPeopleListFilters = {
  search?: string; role?: string; noRole?: boolean; placeId?: string; after?: string; limit?: number; involved?: boolean; accountState?: AccountState;
  // #673 (cn #810): anyAccessRole: holds a role that grants access (not with role or noRole); invitationState: one state.
  anyAccessRole?: boolean; invitationState?: InvitationState;
};
export const ADMIN_LIST_PAGE = 25;
export async function adminPeopleList(clusterName: string, f: AdminPeopleListFilters): Promise<AdminPeopleListPage> {
  const query = `
    query AdminPeopleList($clusterName: String!, $search: String, $role: String, $noRole: Boolean, $placeId: String, $limit: Int, $after: String, $involved: Boolean, $accountState: AccountState, $anyAccessRole: Boolean, $invitationState: InvitationState) {
      adminPeopleList(clusterName: $clusterName, search: $search, role: $role, noRole: $noRole, placeId: $placeId, limit: $limit, after: $after, involved: $involved, accountState: $accountState, anyAccessRole: $anyAccessRole, invitationState: $invitationState) {
        people { individual { ${PERSON_SUMMARY_SELECTION} } placePath roles { id role entity { id name type } start } listedFor access { ${PERSON_ACCESS_SELECTION} } } total next hiddenByFilters roleKeys
      }
    }
  `;
  const given = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== '' && v !== false));
  return (await request<{ adminPeopleList: AdminPeopleListPage }>(query, { clusterName, limit: ADMIN_LIST_PAGE, ...given })).adminPeopleList;
}

// Confirmed with cluster-notebook 2026-12-26 (their #689; na #613): each person whose latest finished check set records
// aside, oldest check first. An Administrator gets everyone, a CSO the clusters they serve; anyone else an empty list,
// not FORBIDDEN (possibleDuplicates' rule). listName: null for ACTIVITY_HISTORY. studyItem: SRP's name for the grade or
// book, null when it couldn't be read. reason: SRP key names and codes only. A person's next full check takes them off.
import type { SrpRecordSection } from '../srpSections';
export type { SrpRecordSection };
// People whose latest SRP person check ended FAILED (#684, Q310; confirmed with cluster-notebook 2026-12-31, #820 part 1),
// oldest first: Administrators see everyone, a CSO the people in a cluster they serve, anyone else none. reason is in
// plain words; errorKind and errorDetail are for Administrators and CSOs. A new check takes the person off at once.
export interface SrpFailedCheck { person: PersonSummary; failedAt: string; reason: string; errorKind: string | null; errorDetail: string | null; retryAfter: string | null }
export async function getSrpFailedChecks(cluster: string): Promise<SrpFailedCheck[]> {
  const query = `query SrpFailedChecks($cluster: String) {
    srpFailedChecks(cluster: $cluster) { person { ${PERSON_SUMMARY_SELECTION} } failedAt reason errorKind errorDetail retryAfter }
  }`;
  return (await request<{ srpFailedChecks: SrpFailedCheck[] }>(query, { cluster })).srpFailedChecks;
}

// SRP data to check (#684 list 2, Q310; confirmed with cluster-notebook 2026-12-31, #820 part 2): values srp-client
// accepted but found odd on someone's record, oldest first, same audience as srpFailedChecks. message is srp-client's
// plain words (never a personal value); where is the part of the record (a list, a grade's or book's label, a field),
// null for the whole record. A later check that no longer reports it takes it off.
export interface SrpDataWarning { person: PersonSummary; code: string; where: string | null; message: string; firstSeen: string; lastSeen: string }
export async function getSrpDataWarnings(cluster: string): Promise<SrpDataWarning[]> {
  const query = `query SrpDataWarnings($cluster: String) {
    srpDataWarnings(cluster: $cluster) { person { ${PERSON_SUMMARY_SELECTION} } code where message firstSeen lastSeen }
  }`;
  return (await request<{ srpDataWarnings: SrpDataWarning[] }>(query, { cluster })).srpDataWarnings;
}

export interface SrpUnreadableRecord { section: SrpRecordSection; listName: string | null; reason: string; studyItem: string | null }
export interface SrpUnreadablePerson { person: PersonSummary; checkedAt: string | null; records: SrpUnreadableRecord[] }
export async function getSrpUnreadableRecords(cluster: string): Promise<SrpUnreadablePerson[]> {
  const query = `query SrpUnreadableRecords($cluster: String) {
    srpUnreadableRecords(cluster: $cluster) { person { ${PERSON_SUMMARY_SELECTION} } checkedAt records { section listName reason studyItem } }
  }`;
  return (await request<{ srpUnreadableRecords: SrpUnreadablePerson[] }>(query, { cluster })).srpUnreadableRecords;
}
