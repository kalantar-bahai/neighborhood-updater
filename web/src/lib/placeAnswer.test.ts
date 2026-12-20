import { describe, it, expect } from 'vitest';
import { placeData, type PlaceAnswer } from './placeAnswer';

const person = (id: string, firstName: string) => ({ roleId: `r${id}`, person: { id, firstName, familyName: 'Example', middleNames: null, nickname: null, inSrp: true } });
const locality: PlaceAnswer = {
  id: 'l1', name: 'Sampleton', type: 'LOCALITY', cluster: { id: 'c1', name: 'NC-1 Example' }, groupOfClusters: null,
  population: null, populationSource: null, households: null, householdsSource: null, roles: [], nuclei: [], localities: [], clusterSrp: null, localitySrp: null,
};
const clusterSrp: NonNullable<PlaceAnswer['clusterSrp']> = {
  milestonePassed: 'Intensive Program of Growth (IPG)', datePassedFirstMilestone: '2016-04-21', datePassedSecondMilestone: null, datePassedThirdMilestone: null,
  isReservoirCluster: false, childrenClassCoordinators: 0, juniorYouthGroupCoordinators: null, studyCircleCoordinators: 2, areaTeachingCommittee: 'ATC',
  geographicSize: 1200, totalPopulation: 1998000, comments: null, readAt: '2026-12-19T23:30:00-05:00',
};
const facts = (a: PlaceAnswer) => Object.fromEntries(placeData(a).srp!.facts.map(f => [f.label, f.value]));

describe('placeData', () => {
  it('shows our population with its source, never SRP’s in its place', () => {
    const p = placeData({ ...locality, type: 'CLUSTER', population: 5, populationSource: 'Made-up survey', clusterSrp });
    expect([p.population, p.populationNote?.text]).toEqual([5, 'Made-up survey']);
  });
  it('shows SRP’s population, marked as SRP’s, until ours is entered; a 0 of ours is entered', () => {
    const p = placeData({ ...locality, type: 'CLUSTER', clusterSrp });
    expect([p.population, p.populationNote?.text]).toEqual([1998000, 'From SRP']);
    expect(placeData({ ...locality, type: 'CLUSTER', population: 0, clusterSrp }).population).toBe(0);
  });
  it('has no population and no note when neither has one', () => {
    expect([placeData(locality).population, placeData(locality).populationNote]).toEqual([null, null]);
  });
  it('lists a role held at the locality and at its cluster once, each person once', () => {
    const p = placeData({ ...locality, roles: [
      { role: 'abm-assistant', heldAt: { id: 'c1' }, holders: [person('1', 'Lou'), person('2', 'Max')] }, { role: 'abm-assistant', heldAt: { id: 'l1' }, holders: [person('1', 'Lou')] }, { role: 'ABM', heldAt: { id: 'c1' }, holders: [person('3', 'Cy')] },
    ] });
    expect(p.roles).toEqual({ 'abm-assistant': ['Lou Example', 'Max Example'], abm: ['Cy Example'] });
    // Each holding apart, with where it is held, for changing it.
    expect(p.holders?.map(h => [h.role, h.at, h.name, h.roleId])).toEqual([['abm-assistant', 'c1', 'Lou Example', 'r1'], ['abm-assistant', 'c1', 'Max Example', 'r2'], ['abm-assistant', 'l1', 'Lou Example', 'r1'], ['abm', 'c1', 'Cy Example', 'r3']]);
  });
  it('tells No and 0 from what SRP did not give', () => {
    expect(facts({ ...locality, type: 'CLUSTER', clusterSrp })).toEqual({
      'Milestone passed': 'Intensive Program of Growth (IPG)', 'First milestone': 'Apr 21, 2016', 'Second milestone': '', 'Third milestone': '', 'Reservoir cluster': 'No',
      "Children's class coordinators": '0', 'Junior youth coordinators': '', 'Study circle coordinators': '2', 'Area Teaching Committee': 'ATC', Size: '1,200',
    });
    expect(facts({ ...locality, localitySrp: { hasLocalFund: true, conductsHomeVisits: null, homesVisited: 25, electoralUnit: 'NC 12', county: null, state: null, localityCode: null, comments: 'x', readAt: '2026-12-19T00:00:00Z' } }))
      .toEqual({ 'Local Fund': 'Yes', 'Home visits': '', 'Homes visited': '25' });
  });
  it('marks an organization or contact that is SRP’s, and not one entered here', () => {
    const p = placeData({ ...locality, organization: 'ASSEMBLY', organizationSource: 'SRP', contactEmail: 'lsa@example.org', contactEmailSource: 'ENTERED', contactPhone: null, contactPhoneSource: null, canEditContact: true });
    expect([p.organization, p.organizationNote?.text, p.contactEmail, p.contactEmailNote, p.contactPhone, p.contactPhoneNote]).toEqual(['ASSEMBLY', 'From SRP', 'lsa@example.org', null, null, null]);
    expect([p.canEditOrganization, p.canEditContact]).toEqual([false, true]);
  });
  it('has SRP’s electoral unit, county, state and code for a locality, each left out when SRP gives none', () => {
    const none = { hasLocalFund: null, conductsHomeVisits: null, homesVisited: null, electoralUnit: null, county: null, state: null, localityCode: null, comments: null, readAt: '2026-12-20T00:00:00Z' };
    const identity = (srp: Partial<typeof none> | Record<string, string>) => placeData({ ...locality, localitySrp: { ...none, ...srp } }).srpIdentity;
    expect(identity({ electoralUnit: 'NC 12', county: 'Example County', state: 'North Carolina', localityCode: 'NC-0001' })).toEqual([
      { label: 'Electoral Unit', value: 'NC 12' }, { label: 'County', value: 'Example County' }, { label: 'State', value: 'North Carolina' }, { label: "Bahá'í Locality Code", value: 'NC-0001' },
    ]);
    expect(identity({ state: 'North Carolina' })).toEqual([{ label: 'State', value: 'North Carolina' }]);
    expect([identity({}), placeData(locality).srpIdentity]).toEqual([[], []]);
  });
  it('has no SRP part until SRP has been read for the place', () => { expect(placeData(locality).srp).toBeNull(); });
});
