import type { ContactSync } from './contactSync';
import { assemblyData, type AssemblyAnswer } from './assembly';
import type { PersonName } from './clusterNotebook/types';
import { formatDate } from './people';
import type { Organization, PlaceData, PlaceFact, PlaceRole } from './place';
import { FROM_SRP, sourceNote } from './sourceNote';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

// cluster-notebook's place and its SRP values, as /api/place gives them to the page. Confirmed with cluster-notebook
// 2026-12-19: every SRP value but readAt can be null (SRP gave nothing), and shows empty.
type ClusterSrp = {
  milestonePassed: string | null;
  datePassedFirstMilestone: string | null; datePassedSecondMilestone: string | null; datePassedThirdMilestone: string | null;
  isReservoirCluster: boolean | null;
  childrenClassCoordinators: number | null; juniorYouthGroupCoordinators: number | null; studyCircleCoordinators: number | null;
  // As SRP's screen has it, an abbreviation such as "ATC", not names.
  areaTeachingCommittee: string | null;
  // SRP's unit isn't read yet, so the number stands alone.
  geographicSize: number | null;
  totalPopulation: number | null;
  comments: string | null;
  readAt: string;
};
type LocalitySrp = { hasLocalFund: boolean | null; conductsHomeVisits: boolean | null; homesVisited: number | null; electoralUnit: string | null; county: string | null; state: string | null; localityCode: string | null; comments: string | null; readAt: string };

type ValueSource = 'ENTERED' | 'SRP' | null;
export type PlaceAnswer = {
  id: string; name: string; type: 'CLUSTER' | 'LOCALITY';
  cluster: { id: string; name: string };
  groupOfClusters: string | null;
  // Only ever our own value; the cluster's in SRP is clusterSrp.totalPopulation.
  population: number | null; populationSource: string | null;
  households: number | null; householdsSource: string | null;
  // A role nobody holds is left out; one role can come twice, held at the locality and at its cluster.
  roles: { role: string; heldAt: { id: string }; holders: { roleId: string; person: PersonName & { inSrp: boolean } }[] }[];
  nuclei: { id: string }[];
  localities: { id: string; name: string; nucleiCount: number }[];
  // A locality's; null or false for a cluster. The value is the one to show, ours or else SRP's, and the source says which.
  organization?: Organization | null; organizationSource?: ValueSource;
  contactEmail?: string | null; contactEmailSource?: ValueSource; contactEmailSync?: ContactSync | null;
  contactPhone?: string | null; contactPhoneSource?: ValueSource; contactPhoneSync?: ContactSync | null;
  canEditOrganization?: boolean; canEditContact?: boolean;
  // Null for a cluster.
  assembly?: AssemblyAnswer | null;
  canEditSpaces?: boolean;
  canEditFields?: boolean;
  canAddPerson?: boolean;
  canStartFamily?: boolean;
  canEditActivities?: boolean;
  narrative?: string | null;
  clusterSrp: ClusterSrp | null;
  localitySrp: LocalitySrp | null;
};

const srpNote = (s: ValueSource | undefined) => (s === 'SRP' ? FROM_SRP : null);
const yesNo = (b: boolean | null) => (b === null ? '' : b ? 'Yes' : 'No');
const figure = (n: number | null) => (n === null ? '' : n.toLocaleString('en-US'));
const date = (d: string | null) => (d ? formatDate(d) : '');
const fact = (label: string, value: string): PlaceFact => ({ label, value });

function clusterFacts(s: ClusterSrp): PlaceFact[] {
  return [
    fact('Milestone passed', s.milestonePassed ?? ''),
    fact('First milestone', date(s.datePassedFirstMilestone)),
    fact('Second milestone', date(s.datePassedSecondMilestone)),
    fact('Third milestone', date(s.datePassedThirdMilestone)),
    fact('Reservoir cluster', yesNo(s.isReservoirCluster)),
    fact("Children's class coordinators", figure(s.childrenClassCoordinators)),
    fact('Junior youth coordinators', figure(s.juniorYouthGroupCoordinators)),
    fact('Study circle coordinators', figure(s.studyCircleCoordinators)),
    fact('Area Teaching Committee', s.areaTeachingCommittee ?? ''),
    fact('Size', figure(s.geographicSize)),
  ];
}

function localityFacts(s: LocalitySrp): PlaceFact[] {
  return [fact('Local Fund', yesNo(s.hasLocalFund)), fact('Home visits', yesNo(s.conductsHomeVisits)), fact('Homes visited', figure(s.homesVisited))];
}

// SRP locks these for our account, so they can't be edited here (#528).
function localityIdentity(s: LocalitySrp): PlaceFact[] {
  // In the owner's order (#532).
  return [fact('County', s.county ?? ''), fact('State', s.state ?? ''), fact("Bahá'í Locality Code", s.localityCode ?? ''), fact('Electoral Unit', s.electoralUnit ?? '')].filter(f => f.value);
}

export function placeData(a: PlaceAnswer): PlaceData {
  // Each role's holders, each person once.
  const people: Record<string, Map<string, string>> = {};
  for (const r of a.roles) for (const { person } of r.holders) (people[r.role.toLowerCase()] ??= new Map()).set(person.id, individualDisplayName(person));
  const srpPopulation = a.clusterSrp?.totalPopulation ?? null;
  const fromSrp = a.population === null && srpPopulation !== null;
  const srp = a.clusterSrp ?? a.localitySrp;
  return {
    id: a.id, type: a.type, name: a.name, cluster: { id: a.cluster.id, name: a.cluster.name }, grouping: a.groupOfClusters,
    population: a.population ?? srpPopulation,
    populationNote: fromSrp ? FROM_SRP : sourceNote(a.populationSource),
    households: a.households,
    householdsNote: sourceNote(a.householdsSource),
    roles: Object.fromEntries(Object.entries(people).map(([role, names]) => [role, [...names.values()]])),
    holders: a.roles.flatMap(r => r.holders.map(h => ({
      role: r.role.toLowerCase() as PlaceRole, at: r.heldAt.id, roleId: h.roleId, id: h.person.id, name: individualDisplayName(h.person), inSrp: h.person.inSrp,
    }))),
    nucleusIds: a.nuclei.map(n => n.id),
    localities: a.localities.map(l => ({ id: l.id, name: l.name, nuclei: l.nucleiCount })),
    srpIdentity: a.localitySrp ? localityIdentity(a.localitySrp) : [],
    organization: a.organization ?? null, organizationNote: srpNote(a.organizationSource),
    contactEmail: a.contactEmail ?? null, contactEmailNote: srpNote(a.contactEmailSource), contactEmailSync: a.contactEmailSync ?? null,
    contactPhone: a.contactPhone ?? null, contactPhoneNote: srpNote(a.contactPhoneSource), contactPhoneSync: a.contactPhoneSync ?? null,
    canEditOrganization: a.canEditOrganization === true, canEditContact: a.canEditContact === true,
    assembly: a.assembly ? assemblyData(a.assembly) : null,
    canEditSpaces: a.canEditSpaces === true,
    canEditFields: a.canEditFields === true, canAddPerson: a.canAddPerson === true, canEditActivities: a.canEditActivities === true, canStartFamily: a.canStartFamily === true,
    narrative: a.narrative ?? null,
    srp: srp && {
      readAt: srp.readAt, comments: srp.comments,
      facts: a.clusterSrp ? clusterFacts(a.clusterSrp) : localityFacts(a.localitySrp!),
    },
  };
}
