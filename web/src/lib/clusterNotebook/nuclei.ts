import type { NucleusBoundary } from '../boundaries';
import { request } from './request';
import { PERMISSION_SET_SELECTION } from './permissions';
import type { PermissionSet } from './permissions';
import type { PlaceType } from './types';

// Shared shape for all four activity rollups (devotionalGathering/childrensClasses/
// juniorYouthGroups/studyCircles). `isOverridden` is per-object, not per-field: true
// when any of number/participants/participantsFof is a human-entered override rather
// than the SRP-derived value (2026-09-14, cluster-notebook).
export interface ActivitySummary {
  number: number | null;
  participants: number | null;
  participantsFof: number | null;
  isOverridden: boolean;
  // Added 2026-09-14. Both human-entered only -- no SRP source exists for either
  // (srp-client has no per-activity roster data yet), so these never get
  // SRP-derived when unset, unlike number/participants/participantsFof.
  facilitators: number | null;
  facilitatorNames: string | null;
  // #563, #568: number and participants include what waits for SRP and people kept here only; true when they do (foldOffSrp).
  offSrp?: boolean;
}

// ActivityType enum values are singular (CHILDRENS_CLASS, not CHILDRENS_CLASSES),
// confirmed against cluster-notebook's schema 2026-09-14.
export type ActivityType = 'DEVOTIONAL_GATHERING' | 'CHILDRENS_CLASS' | 'JUNIOR_YOUTH_GROUP' | 'STUDY_CIRCLE';

const ACTIVITY_SUMMARY_SELECTION = 'number participants participantsFof isOverridden facilitators facilitatorNames waiting { number participants } notInSrp { participants facilitators }';

interface ClusterFields {
  name: string;
  groupOfClusters: string | null;
  growthMilestone: string | null;
  // Plain text, comma-separated "<Name> (<Portfolio>)" entries, sourced from SRP.
  // Read-only, no mutation -- same precedent as groupOfClusters/growthMilestone.
  // Per-person Individual/RoleInNE linkage is explicitly deferred on cluster-notebook's side.
  auxiliaryBoardMembers: string | null;
}

// Confirmed with cluster-notebook directly, 2026-10-04. `at` is always present
// whenever `lastUpdated` itself is non-null (see below); `by` is one of: a
// person's real name; "SRP sync" (the label is reserved, but can't occur yet --
// the SRP read direction isn't built, only outbox bookkeeping exists so far);
// "System" for script/seed writes that opened no audit context; or null when the
// caller's role lacks a separate `can_see_actors` permission (not part of
// PermissionSet, and not something we pre-check -- the server has already
// decided by the time `by` comes back null, so we just branch on it, never ask
// cluster-notebook to re-derive the same answer ourselves).
export interface LastUpdated {
  at: string;
  by: string | null;
}

// Confirmed with cluster-notebook 2026-11-16: srpAction is the latest SRP
// create/rename/delete request for a nucleus (null when none). `status` is a
// plain string so values we don't know yet survive.
export interface SrpAction {
  action: 'create' | 'rename' | 'delete';
  status: string;
  requestedAt: string;
  error: string | null;
  individuals: number | null;
  activities: number | null;
  // Confirmed with cluster-notebook 2026-11-17: true when SRP has applied the change, or may have.
  // Meaningful when status is 'failed'.
  srpChanged: boolean;
}

// The "(x)" beside each Overview estimate: counts of named people. Confirmed with cluster-notebook 2026-11-27: every
// rule is theirs (which nuclei: a Neighborhood plus all its Neighborhood descendants; each person once; hides),
// so the app shows these as they come. Keys are the Overview estimate fields; nucleiCounted is how many nuclei the
// counts cover (1 = just this one). memberCount stays this nucleus's own, for the type-change prompts.
export type NamedCounts = {
  inConversation: number; inEducationalActivities: number; educationalFacilitators: number; devotionalHosts: number;
  protagonists: number; helpingOthers: number; accompanying: number; nucleiCounted: number;
};
export const NAMED_COUNTS_SELECTION = 'namedCounts { inConversation inEducationalActivities educationalFacilitators devotionalHosts protagonists helpingOthers accompanying nucleiCounted }';

// Activity totals: each figure sums every nucleus's effective value (override, else SRP-derived); null when no nucleus
// has one (cluster-notebook 2026-11-27, their #61). Read for a parent page through Nucleus.group (#189).
// offSrp: the figure includes what SRP doesn't have (activities waiting for it, people kept here only), so it is amber.
export interface ActivityCounts { number: number | null; participants: number | null; participantsFof: number | null; offSrp?: boolean }
// #563, agreed with cluster-notebook 2026-12-23 (their #612): activities created here and not yet in SRP, as counts.
// It follows the overrides, field by field, wherever it is given (a typed number gets nothing added), so the app shows
// count + waiting as given and never checks isOverridden for it. Null when nothing waits. At DONE it moves into the
// count in the same commit; participants then become SRP's figure. A FAILED NOT_READ_BACK create shows at the next read.
export interface ActivityWaiting { number: number; participants: number }
// #568, confirmed with cluster-notebook 2026-12-24 (their #616 part 2): people kept on open activities here only (SRP
// doesn't have them), who are on them now; never inside SRP's figures. Wherever `waiting` is; never on devotionals. 0
// for a part whose value is typed in, so figure + notInSrp as given. Null when none. A possible match isn't counted.
export interface ActivityNotInSrp { participants: number; facilitators: number }
// A figure as cluster-notebook sends it, before foldOffSrp.
export type CountsFromCn<T extends ActivityCounts> = Omit<T, 'offSrp'> & { waiting?: ActivityWaiting | null; notInSrp?: ActivityNotInSrp | null };
// Adds both to the figures. Amber when a figure the app shows grew: facilitators (a summary's) aren't shown as a figure.
export function foldOffSrp<T extends ActivityCounts>(c: CountsFromCn<T>): T {
  const { waiting: w, notInSrp: n, ...rest } = c;
  const out = { ...rest } as Record<string, unknown> & ActivityCounts;
  if (w) {
    out.number = (out.number ?? 0) + w.number;
    out.participants = (out.participants ?? 0) + w.participants;
  }
  if (n) {
    if (n.participants) out.participants = (out.participants ?? 0) + n.participants;
    if (n.facilitators && 'facilitators' in out) out.facilitators = ((out.facilitators as number | null) ?? 0) + n.facilitators;
  }
  out.offSrp = !!w || !!n?.participants;
  return out as T;
}
const KIND_KEYS = ['devotionalGathering', 'childrensClasses', 'juniorYouthGroups', 'studyCircles'] as const;
// Each of the four kinds folded, the rest kept; a kind that is null stays null. `o` is typed as the app sees it, but
// arrives as cluster-notebook sends it (CountsFromCn): this is where one becomes the other.
export function foldKinds<T extends object>(o: T): T {
  const out = { ...o } as Record<string, unknown>;
  for (const k of KIND_KEYS) {
    const c = out[k] as CountsFromCn<ActivityCounts> | null | undefined;
    if (c) out[k] = foldOffSrp(c);
  }
  return out as T;
}
export interface ActivityTotals {
  nucleiCounted: number;
  devotionalGathering: ActivityCounts; childrensClasses: ActivityCounts;
  juniorYouthGroups: ActivityCounts; studyCircles: ActivityCounts;
}
export const ACTIVITY_COUNTS = '{ number participants participantsFof waiting { number participants } notInSrp { participants facilitators } }';

const SRP_SELECTION = 'inSrp srpName srpAction { action status requestedAt error individuals activities srpChanged }';

export interface NucleusFields {
  // `inSrp` and `srpAction` are optional here only so existing NucleusFields fixtures keep compiling.
  inSrp?: boolean;
  // Confirmed with cluster-notebook (members of a nucleus): isHome means the
  // nucleus has its own Setting (any Neighborhood; inSrp = linked to SRP); memberCount counts the nucleus's members; srpPlace is the
  // SRP neighbourhood it is linked to. Optional for the same reason as inSrp: existing fixtures keep compiling.
  isHome?: boolean;
  memberCount?: number;
  namedCounts?: NamedCounts;
  srpPlace?: { id: string; name: string } | null;
  // Confirmed with cluster-notebook 2026-11-18 (#39): SRP's last-known name for a home nucleus's FN; null unless inSrp.
  srpName?: string | null;
  srpAction?: SrpAction | null;
  stage: string | null;
  locality: string | null;
  populationMakeup: string | null;
  population: number | null;
  // Confirmed with cluster-notebook 2026-12-05 (#269): where an imported population came from, e.g. "ACS 5-year
  // estimate 2020-2024 (released 2025), census block group acs_pop". Null when entered by hand or read from SRP;
  // any other change to population clears it. Optional so existing fixtures keep compiling.
  populationSource?: string | null;
  // Confirmed with cluster-notebook 2026-12-05 (#286), the same idea for the census import: householdsSource and
  // populationMakeupSource say where households and populationMakeup came from (cleared by any other change);
  // areaSqMi is the neighbourhood's area in square miles (census land area, or measured from a drawn shape; not sent
  // to SRP; null if not measured or not a Neighborhood). Optional, as above. areaSource isn't read: the Map card doesn't
  // say how the area was measured (owner, 2026-12-13).
  householdsSource?: string | null;
  populationMakeupSource?: string | null;
  areaSqMi?: number | null;
  households: number | null;
  connectedPopulation: number | null;
  connectedHouseholds: number | null;
  // The following eight, added 2026-10-07, are a different kind of field from
  // population/households/connectedPopulation/connectedHouseholds above: hand-
  // entered estimates, synced BOTH WAYS with SRP's FocusNeighbourhood record (SRP
  // sums across co-located nuclei on write -- same rule as households). Null means
  // "not recorded", never coerce to 0. Deliberately NOT derived from our own role-
  // assignment lists (protagonist/promoter/accompanier workers()) or from activity-
  // summary totals -- SRP itself only stores numbers, never names, so a count
  // derived from our lists could never round-trip with it. The role lists stay,
  // for naming specific individuals, but these numbers are now independently
  // editable -- confirmed with cluster-notebook directly. `protagonists` is their
  // term for what our UI calls "Promoting" (SRP: "protagonists promoting") --
  // unrelated to our own 'protagonist' role, which we display as "Helping Others".
  inConversation: number | null;
  inCommunityActivities: number | null;
  protagonists: number | null;
  devotionalHosts: number | null;
  inEducationalActivities: number | null;
  educationalFacilitators: number | null;
  helpingOthers: number | null;
  accompanying: number | null;
  hasSocialAction: boolean | null;
  socialActionDescription: string | null;
  hasCommunityGatherings: boolean | null;
  communityGatheringDescription: string | null;
  narrative: string | null;
  // Read-only, no mutation on cluster-notebook's side for any of these three —
  // every Nucleus is guaranteed a Cluster (non-null), per cluster-notebook 2026-09-13.
  cluster: ClusterFields;
  // Writable, but only meaningfully so when the nucleus has no `location`: when a
  // location IS set, this always reads "Neighborhood" regardless of what's stored
  // or written (cluster-notebook 2026-09-13). By design, not a bug -- Network/
  // Population nuclei aren't location-bound, so they naturally take the settable path.
  nucleusType: string | null;
  // Added 2026-09-14 -- backed by the same generic containment primitive (parentId)
  // used for the Setting->Locality->Cluster geographic chain, now also applied to
  // Nucleus->Nucleus for our "pocket" grouping (e.g. distinct population-specific
  // nuclei nested under a shared parent neighborhood). One-hop lookup, null if
  // unset. Write side is updateNucleus's `parentNucleusName` patch field -- no
  // cycle-guard on their side, human-entered data.
  // Confirmed with cluster-notebook 2026-11-29: `parentName` is null when there is no
  // parent, it is archived, or it isn't a Nucleus; whoever can read the child gets it,
  // including someone who can't read the parent itself.
  parentName: string | null;
  // The raw value `locationName` sets -- distinct from locality/cluster above,
  // which are both DERIVED by walking up from this. Every nucleus has one (at
  // minimum its own Cluster) -- cluster-notebook commit c40fb54, 2026-10-08,
  // superseding their own earlier guidance that null was legitimate here
  // (including for a "pocket" -- see parentNucleus above; a pocket now needs a
  // Cluster or Locality too, specifically to stay off a Setting, which is the one
  // place SRP sums counts together). `type` says which tier `name` is at, and
  // governs nucleusType below: at a SETTING, type is always forced to
  // "Neighborhood" (attempting to set anything else now raises a real error,
  // not a silent revert); at a CLUSTER or LOCALITY, nucleusType is freely
  // settable. Naming a Nucleus here is rejected server-side (that's
  // parentNucleusName's job, not this field's); `null` is also rejected now --
  // this should only ever actually be null for a handful of already-archived
  // (soft-deleted) nuclei that predate this rule.
  location: { name: string; type: PlaceType } | null;
  // Aggregated server-side across this Nucleus's own fields AND all four
  // ActivitySummary rows -- whichever changed most recently (so an activity-only
  // edit moves this too, by design: both show up on the same detail page).
  // Non-null only once something has actually been audited -- null for a nucleus
  // created/last-touched before cluster-notebook's audit logging began,
  // 2026-09-25 (no row to report, not an unknown actor). See LastUpdated above
  // for what `by` can be.
  lastUpdated: LastUpdated | null;
}

// Deliberately not `extends NucleusFields` — the picker (getAllNuclei's caller)
// doesn't need population/households/connected*, and its query below doesn't
// request them, so keep this decoupled from NucleusFields' full shape.
// Only what Home uses, or a page opened from it and "+ Add" take from its rows (#191): the list is read on every load
// and return to Home, so it stays small as nuclei grow. Activity summaries, population makeup, two cluster fields,
// srpName and most of srpAction are read by the nucleus page's own query instead.
export interface NucleusSummary {
  // Confirmed with cluster-notebook 2026-11-25: a stable uuid that survives renames. Used for the address bar.
  id: string;
  name: string;
  inSrp?: boolean;
  srpAction: Pick<SrpAction, 'action' | 'status' | 'srpChanged'> | null;
  stage: string | null;
  locality: string | null;
  nucleusType: string | null;
  // Added 2026-09-14 so the picker's grouping/cluster display comes from cluster-notebook.
  cluster: Pick<ClusterFields, 'name' | 'groupOfClusters'>;
  // Added 2026-09-14 for the same reason -- see NucleusFields.parentName.
  parentName: string | null;
  // srpStateFor uses `type` to show a given-up (moved to Cluster) nucleus as local-only; `id` and `localityId` give
  // the Home list each nucleus's Locality (see localityIdOf), so "+ Add" needn't wait for the localities (#179).
  location?: { type: PlaceType; id: string; localityId: string | null } | null;
  // Added 2026-09-24 for real per-nucleus authorization -- fetched in the same
  // request as the rest of the list (cluster-notebook designed this as a field
  // specifically so a list of nuclei costs one request, not one per nucleus). createableEntityTypes isn't read here:
  // Home takes it from the clusters (getClusters); the page's checks use the other six.
  myPermissions: Omit<PermissionSet, 'createableEntityTypes'>;
  // The Home card's number (#292). Confirmed with cluster-notebook 2026-12-04: batched for the list (their #253).
  namedCounts?: Pick<NamedCounts, 'devotionalHosts' | 'educationalFacilitators'> | null;
}

// Deliberately not `extends ClusterFields` -- same reasoning as NucleusSummary not
// extending NucleusFields above: this is the create-flow's own purpose-built shape,
// decoupled from the fuller ClusterFields nested under Nucleus/NucleusSummary, which
// has no use for myPermissions and never requests it.
interface ClusterSummary {
  name: string;
  myPermissions: PermissionSet;
}

// No top-level clusters query existed until 2026-09-14 (Cluster was only reachable
// nested under Nucleus.cluster) -- added specifically to back our "+Add" cluster
// picker. Deliberately no inline cluster creation: clusters are real, SRP-sourced
// geographic entities, not something a user invents ad hoc.
//
// myPermissions added 2026-10-05, mirroring Nucleus.myPermissions (same reason:
// cluster-notebook designed it as a field so a list of clusters costs one request,
// not one per cluster) -- determines whether "+Add nucleus" shows at all (true if
// ANY cluster's createableEntityTypes includes 'nucleus') and which clusters
// CreateNucleusModal's dropdown should actually offer, so the UI and the PUT route's
// own enforcement agree by construction rather than by coincidence. Dropped
// groupOfClusters/growthMilestone/auxiliaryBoardMembers from the query -- confirmed
// unused by this function's one caller, which only ever read `.name`.
export async function getClusters(): Promise<ClusterSummary[]> {
  const query = `
    query GetClusters {
      clusters { name myPermissions { ${PERMISSION_SET_SELECTION} } }
    }
  `;
  const data = await request<{ clusters: ClusterSummary[] }>(query, {});
  return data.clusters;
}

// Backs the Location picker (2026-10-08) -- scoped to one cluster at a time (a
// nucleus's own cluster is fixed, so there's never a reason to fetch every
// cluster's tree). `clusters`/`Cluster.localities`/`Locality.settings` all take
// an optional name to narrow the query like a path; passing it at the top level
// here is enough to get just this one cluster's localities back. Each level is
// already scoped to what the caller can read -- a Locality/Setting simply isn't
// in the tree if it isn't readable, so an empty array here can mean either "this
// cluster really has none" or "the caller can't see any"; either way there's
// nothing to offer. `srpLinked`/`nuclei` (confirmed with cluster-notebook
// directly) are what let the picker warn before summing a nucleus's counts into
// a Setting that already has others -- `nuclei` lists whoever's already there
// (filter out this nucleus's own name before displaying it as "shared with").
interface SettingOption {
  name: string;
  srpLinked: boolean;
  nuclei: string[];
}
export interface LocalityOption {
  id: string;
  name: string;
  settings: SettingOption[];
}

export async function getLocationOptions(clusterName: string): Promise<LocalityOption[]> {
  const query = `
    query GetLocationOptions($clusterName: String) {
      clusters(name: $clusterName) {
        localities { id name settings { name srpLinked nuclei } }
      }
    }
  `;
  const data = await request<{ clusters: { localities: LocalityOption[] }[] }>(query, { clusterName });
  return data.clusters[0]?.localities ?? [];
}

// Identity-only at creation -- everything else (location, nucleusType, stage,
// population, activities, worker roles) goes through the same update mutations
// used for editing, not through this call. Returns null for an unknown
// clusterName (same "not found -> null" convention as everywhere else); throws a
// real GraphQL error for a duplicate name (global uniqueness, enforced at the DB
// level on cluster-notebook's side, 2026-09-14) -- distinguishable from the null
// case so callers can tell "bad cluster" from "name taken".
// Confirmed with cluster-notebook 2026-11-16: the optional srpLocalityName asks
// cluster-notebook to also create the nucleus in SRP under that locality; SRP
// failures surface as coded errors (e.g. SRP_NAME_CLASH, see
// ClusterNotebookCodedError). Sent only when given.
// Confirmed with cluster-notebook 2026-11-27 (their #60): parentNucleusId creates the nucleus under that parent in
// the same all-or-nothing call. Without srpLocalityName it is placed at the parent's Locality (or the Cluster).
// Refusals create nothing: PARENT_FORBIDDEN (no edit rights on the parent), PARENT_OTHER_CLUSTER, or an
// uncoded error for an unknown parent id.
export async function createNucleus(name: string, clusterName: string, srpLocalityName?: string, parentNucleusId?: string): Promise<NucleusFields | null> {
  const mutation = `
    mutation CreateNucleus($name: String!, $clusterName: String!, $srpLocalityName: String, $parentNucleusId: String) {
      createNucleus(name: $name, clusterName: $clusterName, srpLocalityName: $srpLocalityName, parentNucleusId: $parentNucleusId) {
        ${NUCLEUS_FIELDS_SELECTION}
      }
    }
  `;
  const variables: Record<string, unknown> = { name, clusterName };
  if (srpLocalityName !== undefined) variables.srpLocalityName = srpLocalityName;
  if (parentNucleusId !== undefined) variables.parentNucleusId = parentNucleusId;
  const data = await request<{ createNucleus: NucleusFields | null }>(mutation, variables);
  return data.createNucleus;
}

// Confirmed with cluster-notebook 2026-11-16: pushes an existing nucleus to SRP.
// Returns the refreshed fields (srpAction reflects the new request).
export async function pushNucleusToSrp(name: string): Promise<NucleusFields | null> {
  const mutation = `
    mutation PushNucleusToSrp($name: String!) {
      pushNucleusToSrp(name: $name) {
        ${NUCLEUS_FIELDS_SELECTION}
      }
    }
  `;
  const data = await request<{ pushNucleusToSrp: NucleusFields | null }>(mutation, { name });
  return data.pushNucleusToSrp;
}

// Soft delete on cluster-notebook's side (2026-09-14) -- the Nucleus row persists
// (archivedAt set) but disappears from nuclei/nucleus(name)/parentNucleus immediately.
// The delete of a home nucleus's SRP neighbourhood is queued separately and follows once SRP accepts.
// ActivitySummaryOverride rows are hard-deleted; real Activity rows are reassigned
// (never deleted) to parentNucleus, else resolved Locality, else resolved Cluster;
// current RoleInNE role-holders are ended. Children pointing here via parentNucleus
// are nulled out, not cascade-deleted. Returns false for "never existed" and
// "already deleted" alike -- the same idempotent-delete convention used elsewhere.
export async function deleteNucleus(name: string): Promise<boolean> {
  const mutation = `
    mutation DeleteNucleus($name: String!) {
      deleteNucleus(name: $name)
    }
  `;
  const data = await request<{ deleteNucleus: boolean }>(mutation, { name });
  return data.deleteNucleus;
}

export async function getAllNuclei(): Promise<NucleusSummary[]> {
  const query = `
    query GetAllNuclei {
      nuclei {
        id name stage locality nucleusType
        cluster { name groupOfClusters }
        parentName
        location { type id localityId }
        myPermissions { canRead canWrite canChangeIdentity canDelete canAssignRoles assignableRoles }
        inSrp srpAction { action status srpChanged }
        namedCounts { devotionalHosts educationalFacilitators }
      }
    }
  `;
  const data = await request<{ nuclei: NucleusSummary[] }>(query, {});
  return data.nuclei;
}

// Q201 (confirmed with cluster-notebook 2026-12-13, their #469): where the user may add a person. createableEntityTypes
// has "individual" on every nucleus for a cluster-level creator, and for a role that allows it on the role's nucleus
// and every one under it. It means "in scope": only a Neighborhood is a place to put someone.
// The list can hold other types too ("nucleus", "setting", "activity"), so callers read only "individual".
export interface PersonNucleus { name: string; nucleusType: string | null; cluster: { name: string }; myPermissions: { createableEntityTypes: string[] } }
export async function getPersonNuclei(): Promise<PersonNucleus[]> {
  const query = `query PersonNuclei { nuclei { name nucleusType cluster { name } myPermissions { createableEntityTypes } } }`;
  return (await request<{ nuclei: PersonNucleus[] }>(query, {})).nuclei;
}

const NUCLEUS_FIELDS_SELECTION = 'stage locality populationMakeup population populationSource households householdsSource populationMakeupSource areaSqMi connectedPopulation connectedHouseholds '
  + 'inConversation inCommunityActivities protagonists devotionalHosts inEducationalActivities educationalFacilitators helpingOthers accompanying '
  + 'hasSocialAction socialActionDescription hasCommunityGatherings communityGatheringDescription narrative nucleusType '
  + 'cluster { name groupOfClusters growthMilestone auxiliaryBoardMembers } parentName lastUpdated { at by } '
  + 'location { name type } isHome memberCount ' + NAMED_COUNTS_SELECTION + ' ' + SRP_SELECTION;

export async function getNucleusFields(nucleusName: string): Promise<NucleusFields | null> {
  const query = `
    query GetNucleusFields($name: String!) {
      nucleus(name: $name) { ${NUCLEUS_FIELDS_SELECTION} }
    }
  `;
  const data = await request<{ nucleus: NucleusFields | null }>(query, { name: nucleusName });
  return data.nucleus;
}

export async function updateNucleus(
  nucleusName: string,
  // NOTE: no `locality` here -- REMOVED from NucleusPatch 2026-09-13, and never
  // coming back: it's a read-only derived value (walked up from `locationName`
  // below), not a hand-entered field.
  patch: {
    // Confirmed with cluster-notebook 2026-11-16: rename via the patch (gated by
    // canChangeIdentity; for SRP-linked nuclei it queues an SRP rename action).
    name?: string;
    stage?: string; populationMakeup?: string;
    population?: number | null; households?: number | null;
    connectedPopulation?: number | null; connectedHouseholds?: number | null;
    // The following eight -- see NucleusFields' own comment above for what makes
    // them different (SRP-synced estimates, independent of our role lists).
    inConversation?: number | null; inCommunityActivities?: number | null;
    protagonists?: number | null; devotionalHosts?: number | null;
    inEducationalActivities?: number | null; educationalFacilitators?: number | null;
    helpingOthers?: number | null; accompanying?: number | null;
    hasSocialAction?: boolean | null; socialActionDescription?: string;
    hasCommunityGatherings?: boolean | null; communityGatheringDescription?: string;
    narrative?: string;
    nucleusType?: string;
    // Members of a nucleus: localityId places a nucleus in a locality (NEEDS_LOCALITY when
    // a Neighborhood has none); membersOnTypeChange says what to do with members when the type changes
    // (HAS_MEMBERS when omitted and there are some).
    localityId?: string;
    membersOnTypeChange?: 'MOVE_IN' | 'END';
    // Added 2026-09-14 -- the parent's name (read back as `parentName`). null clears
    // the parent; an unknown name throws a real error rather than silently no-opping.
    parentNucleusName?: string | null;
    // Added 2026-10-08 -- any Cluster/Locality/Setting name (never a Nucleus --
    // cluster-notebook rejects that, pointing at parentNucleusName instead, as of
    // their commit 7142aab). `null` is ALSO rejected as of commit c40fb54, same
    // day -- every nucleus must have a location (at minimum its own Cluster), so
    // our UI should never actually send null here; the type stays nullable only
    // because the field itself is (not because sending null is ever a good idea).
    // Same gate as `name`/identity changes generally (canChangeIdentity).
    locationName?: string | null;
  }
): Promise<NucleusFields | null> {
  const mutation = `
    mutation UpdateNucleus($name: String!, $patch: NucleusPatch!) {
      updateNucleus(name: $name, patch: $patch) {
        ${NUCLEUS_FIELDS_SELECTION}
      }
    }
  `;
  const data = await request<{ updateNucleus: NucleusFields | null }>(mutation, { name: nucleusName, patch });
  if (data.updateNucleus === null) {
    throw new Error(`cluster-notebook has no nucleus named "${nucleusName}" — nucleus fields not saved`);
  }
  return data.updateNucleus;
}

export interface ActivitySummaries {
  devotionalGathering: ActivitySummary | null;
  childrensClasses: ActivitySummary | null;
  juniorYouthGroups: ActivitySummary | null;
  studyCircles: ActivitySummary | null;
}

export async function getActivitySummaries(nucleusName: string): Promise<ActivitySummaries | null> {
  const query = `
    query GetActivitySummaries($name: String!) {
      nucleus(name: $name) {
        devotionalGathering { ${ACTIVITY_SUMMARY_SELECTION} }
        childrensClasses { ${ACTIVITY_SUMMARY_SELECTION} }
        juniorYouthGroups { ${ACTIVITY_SUMMARY_SELECTION} }
        studyCircles { ${ACTIVITY_SUMMARY_SELECTION} }
      }
    }
  `;
  const data = await request<{ nucleus: ActivitySummaries | null }>(query, { name: nucleusName });
  return data.nucleus && foldKinds(data.nucleus);
}

export async function updateActivitySummary(
  nucleusName: string,
  activityType: ActivityType,
  // Each field is genuinely optional, not just nullable -- confirmed with
  // cluster-notebook directly, 2026-10-03. Their resolver defaults these three
  // arguments to strawberry.UNSET and only assigns a field when it's not UNSET,
  // so a field this function is never TOLD about must be omitted from the GraphQL
  // variables entirely, not defaulted to null -- null is a real, explicit "clear
  // this field", indistinguishable server-side from a deliberate clear. request()'s
  // JSON.stringify drops object keys whose value is undefined, so building
  // `variables` by only setting the keys actually present in `fields` (never
  // `?? null`) is what gets this right.
  fields: { number?: number | null; participants?: number | null; participantsFof?: number | null }
): Promise<ActivitySummaries | null> {
  const mutation = `
    mutation UpdateActivitySummary($nucleusName: String!, $activityType: ActivityType!, $number: Int, $participants: Int, $participantsFof: Int) {
      updateActivitySummary(
        nucleusName: $nucleusName, activityType: $activityType,
        number: $number, participants: $participants, participantsFof: $participantsFof
      ) {
        devotionalGathering { ${ACTIVITY_SUMMARY_SELECTION} }
        childrensClasses { ${ACTIVITY_SUMMARY_SELECTION} }
        juniorYouthGroups { ${ACTIVITY_SUMMARY_SELECTION} }
        studyCircles { ${ACTIVITY_SUMMARY_SELECTION} }
      }
    }
  `;
  const variables: Record<string, unknown> = { nucleusName, activityType };
  if ('number' in fields) variables.number = fields.number;
  if ('participants' in fields) variables.participants = fields.participants;
  if ('participantsFof' in fields) variables.participantsFof = fields.participantsFof;
  const data = await request<{ updateActivitySummary: ActivitySummaries | null }>(mutation, variables);
  if (data.updateActivitySummary === null) {
    throw new Error(`cluster-notebook has no nucleus named "${nucleusName}" — activity summary not saved`);
  }
  return foldKinds(data.updateActivitySummary);
}

// Just the counts, re-read after each change on the page so the "(x)" figures update at once. null when the
// nucleus isn't found.
type NucleusCounts = { memberCount: number; namedCounts: NamedCounts };
// The nucleus's boundaries for the map card (#297), read only when that card opens: each shape's geometry is a few
// KB, up to about 20 KB (cluster-notebook 2026-12-04). null when the nucleus can't be read.
export async function getNucleusBoundaries(nucleusName: string): Promise<NucleusBoundary[] | null> {
  const query = `
    query NucleusBoundaries($name: String!) {
      nucleus(name: $name) { boundaries { kind source name key geometry validFrom } }
    }
  `;
  const data = await request<{ nucleus: { boundaries: NucleusBoundary[] } | null }>(query, { name: nucleusName });
  return data.nucleus?.boundaries ?? null;
}

export async function getNucleusCounts(nucleusName: string): Promise<NucleusCounts | null> {
  const query = `
    query NucleusCounts($name: String!) {
      nucleus(name: $name) { memberCount ${NAMED_COUNTS_SELECTION} }
    }
  `;
  const data = await request<{ nucleus: NucleusCounts | null }>(query, { name: nucleusName });
  return data.nucleus;
}
