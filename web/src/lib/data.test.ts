import { describe, test, expect, vi, beforeEach } from 'vitest';

import { facilitatorsFromClusterNotebook, facilitatorsCountFromClusterNotebook } from './data';
import type { ActivitySummary } from './clusterNotebook';

vi.mock('./clusterNotebook', async (importOriginal) => ({
  ClusterNotebookCodedError: (await importOriginal<typeof import('./clusterNotebook')>()).ClusterNotebookCodedError,
  getActivitySummaries: vi.fn(),
  updateActivitySummary: vi.fn(),
  getNucleusFields: vi.fn(),
  updateNucleus: vi.fn(),
  getNucleusWorkers: vi.fn(),
  createNucleus: vi.fn(),
  deleteNucleus: vi.fn(),
  getLocationOptions: vi.fn(),
  individualDisplayName: vi.fn((ind: { firstName?: string | null }) => ind.firstName ?? ''),
}));

import {
  getActivitySummaries, updateActivitySummary, getNucleusFields, updateNucleus, getNucleusWorkers, createNucleus, deleteNucleus,
  getLocationOptions, ClusterNotebookCodedError,
} from './clusterNotebook';
import { getRowData, saveRowData, createRowData, deleteRowData } from './data';

const mockGetActivitySummaries = vi.mocked(getActivitySummaries);
const mockUpdateActivitySummary = vi.mocked(updateActivitySummary);
const mockGetNucleusFields = vi.mocked(getNucleusFields);
const mockUpdateNucleus = vi.mocked(updateNucleus);
const mockGetNucleusWorkers = vi.mocked(getNucleusWorkers);
const mockCreateNucleus = vi.mocked(createNucleus);
const mockDeleteNucleus = vi.mocked(deleteNucleus);
const mockGetLocationOptions = vi.mocked(getLocationOptions);

const TOTALS = {
  nucleiCounted: 3,
  devotionalGathering: { number: 1, participants: 8, participantsFof: null },
  childrensClasses: { number: null, participants: null, participantsFof: null },
  juniorYouthGroups: { number: 2, participants: 9, participantsFof: 4 },
  studyCircles: { number: 0, participants: 0, participantsFof: 0 },
};
const NAMED = { inConversation: 37, inEducationalActivities: 15, educationalFacilitators: 6, devotionalHosts: 5, protagonists: 0, helpingOthers: 1, accompanying: 2, nucleiCounted: 4 };

describe('getRowData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default: no workers, for tests that don't care about the worker lists specifically.
    mockGetNucleusWorkers.mockResolvedValue([]);
    // Default: no location options, for tests that don't care about the location
    // picker specifically.
    mockGetLocationOptions.mockResolvedValue([]);
    // Default: no activity data, for tests that don't care about the activities card specifically.
    mockGetActivitySummaries.mockResolvedValue(null);
  });

  test('maps all four activity rollups from cluster-notebook', async () => {
    mockGetActivitySummaries.mockResolvedValue({
      devotionalGathering: { number: 4, participants: 30, participantsFof: 10, isOverridden: false, facilitators: null, facilitatorNames: 'Dave' },
      childrensClasses: { number: 1, participants: 10, participantsFof: 2, isOverridden: true, facilitators: null, facilitatorNames: 'Alice' },
      juniorYouthGroups: { number: 2, participants: 20, participantsFof: 3, isOverridden: false, facilitators: null, facilitatorNames: null },
      studyCircles: { number: 3, participants: 30, participantsFof: 4, isOverridden: false, facilitators: null, facilitatorNames: '' },
    });

    const result = await getRowData('Alpha');

    expect(mockGetActivitySummaries).toHaveBeenCalledWith('Alpha');
    expect(result?.row.activities.devotionals).toEqual({ act: '4', part: '30', fof: '10', isOverridden: false });
    expect(result?.row.activities.ccs).toEqual({ act: '1', part: '10', fof: '2', isOverridden: true });
    expect(result?.row.activities.jygs).toEqual({ act: '2', part: '20', fof: '3', isOverridden: false });
    expect(result?.row.activities.scs).toEqual({ act: '3', part: '30', fof: '4', isOverridden: false });
    expect(result?.row.facilitators).toBe('Alice; Dave');
  });

  test('renders a null cluster-notebook value as empty strings, not overridden', async () => {
    const result = await getRowData('Alpha');

    expect(result?.row.activities.devotionals).toEqual({ act: '', part: '', fof: '', isOverridden: false });
    expect(result?.row.activities.ccs).toEqual({ act: '', part: '', fof: '', isOverridden: false });
  });

  test('returns null when the nucleus is not found in cluster-notebook', async () => {
    mockGetNucleusFields.mockResolvedValue(null);

    const result = await getRowData('Nonexistent');

    expect(result).toBeNull();
  });

  test('returns the nucleus name and fields directly from cluster-notebook', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: 'Advanced/5', locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: '', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const result = await getRowData('Newly Created');

    expect(result).not.toBeNull();
    expect(result?.row.nucleus).toBe('Newly Created');
    expect(result?.row.stage).toBe('Advanced/5');
  });

  test('uses the caller-supplied nucleusName as the canonical name', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);

    const result = await getRowData('Alpha');

    expect(result?.row.nucleus).toBe('Alpha');
  });

  test('returns srp state and action', async () => {
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: 'Neighborhood', parentNucleus: null,
      cluster: { name: 'NC-1 Test', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null, location: null,
      inSrp: false,
      srpAction: { action: 'create', status: 'refused', requestedAt: '2026-11-16T00:00:00Z', error: 'Name taken', individuals: null, activities: null, srpChanged: false },
    });

    const result = await getRowData('Alpha');

    expect(result?.srp.state).toBe('REFUSED');
    expect(result?.srp.action?.error).toBe('Name taken');
    expect(result?.srp.isHome).toBe(false);
  });

  // A home nucleus with a rename waiting is PENDING, but its residents still belong to it.
  test('isHome follows the isHome field even while an SRP change is pending', async () => {
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: 'Neighborhood', parentNucleus: null,
      cluster: { name: 'NC-1 Test', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null, location: null,
      inSrp: true, isHome: true,
      srpAction: { action: 'rename', status: 'pending', requestedAt: '2026-11-18T00:00:00Z', error: null, individuals: null, activities: null, srpChanged: false },
    });

    const result = await getRowData('Alpha');

    expect(result?.srp.state).toBe('PENDING');
    expect(result?.srp.isHome).toBe(true);
  });

  test('propagates a cluster-notebook read failure', async () => {
    mockGetActivitySummaries.mockRejectedValue(new Error('cluster-notebook request failed: 500 Internal Server Error'));

    await expect(getRowData('Alpha')).rejects.toThrow('cluster-notebook request failed');
  });

  test('maps nucleusFields onto the row', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: 'Advanced/5', locality: 'Durham', populationMakeup: 'Students',
      population: 500, households: 120, connectedPopulation: 80, connectedHouseholds: 30,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: true, socialActionDescription: 'Cleanup drive', hasCommunityGatherings: false, communityGatheringDescription: null,
      narrative: 'A growing community of practice.',
      nucleusType: 'Neighborhood',
      parentNucleus: null,
      cluster: {
        name: 'NC-215 Triangle', groupOfClusters: 'NC Eastern', growthMilestone: 'IPG Embracing Large Numbers',
        auxiliaryBoardMembers: 'Pat Doe (Propagation), Sam Roe (Protection)',
      },
      lastUpdated: null,
      location: null,
    });

    const result = await getRowData('Alpha');

    expect(mockGetNucleusFields).toHaveBeenCalledWith('Alpha');
    expect(result?.row.stage).toBe('Advanced/5');
    expect(result?.row.locality).toBe('Durham');
    expect(result?.row.makeup).toBe('Students');
    expect(result?.row.totalPop).toBe('500');
    expect(result?.row.totalHH).toBe('120');
    expect(result?.row.indNum).toBe('80');
    expect(result?.row.hhNum).toBe('30');
    expect(result?.row.presence).toBe('Yes');
    expect(result?.row.notesPresence).toBe('Cleanup drive');
    expect(result?.row.gatherings).toBe('No');
    expect(result?.row.notesGatherings).toBe('');
    expect(result?.row.narrative).toBe('A growing community of practice.');
    expect(result?.row.cluster).toBe('NC-215 Triangle');
    expect(result?.row.grouping).toBe('NC Eastern');
    expect(result?.row.pg).toBe('M3');
    expect(result?.row.clusterCode).toBe('NC-215');
    expect(result?.row.nucleusType).toBe('Neighborhood');
    expect(result?.row.auxBoard).toBe('Pat Doe (Propagation), Sam Roe (Protection)');
  });

  test('derives clusterCode as the first token of cluster.name', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const result = await getRowData('Alpha');

    expect(result?.row.clusterCode).toBe('NC-215');
  });

  test('derives an empty clusterCode when the cluster name is empty', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: '', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const result = await getRowData('Alpha');

    expect(result?.row.clusterCode).toBe('');
  });

  test('translates all three known growthMilestone values to M1/M2/M3', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);

    const cases: [string, string][] = [
      ['Programme of Growth (PG)', 'M1'],
      ['Intensive Program of Growth (IPG)', 'M2'],
      ['IPG Embracing Large Numbers', 'M3'],
    ];
    for (const [growthMilestone, expectedPg] of cases) {
      mockGetNucleusFields.mockResolvedValue({
        stage: null, locality: null, populationMakeup: null,
        population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
        inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
        inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
        hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
        narrative: null,
        nucleusType: 'Neighborhood',
        parentNucleus: null,
        cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone, auxiliaryBoardMembers: null },
        lastUpdated: null,
        location: null,
      });
      const result = await getRowData('Alpha');
      expect(result?.row.pg).toBe(expectedPg);
    }
  });

  test('renders a null growthMilestone as an empty pg, not a mismatched code', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const result = await getRowData('Alpha');

    expect(result?.row.pg).toBe('');
    expect(result?.row.grouping).toBe('');
  });

  test('renders a null cluster-notebook nucleus-fields value as empty strings', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: '', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const result = await getRowData('Alpha');

    expect(result?.row.stage).toBe('');
    expect(result?.row.locality).toBe('');
    expect(result?.row.makeup).toBe('');
    expect(result?.row.presence).toBe('');
    expect(result?.row.gatherings).toBe('');
    expect(result?.row.narrative).toBe('');
    expect(result?.row.auxBoard).toBe('');
  });

  test('fetches accompanier/protagonist/abm-assistant/contact/promoter workers from cluster-notebook, mapped to {id, name, email}', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: '', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });
    const blank = { familyName: null, middleNames: null, nickname: null, sex: null, phone: null, ageCategory: null };
    mockGetNucleusWorkers.mockImplementation(async (_name: string, role: string) => {
      if (role === 'accompanier') return [{ id: '1', firstName: 'Alice', email: null, ...blank }];
      if (role === 'protagonist') return [{ id: '2', firstName: 'Bob', email: null, ...blank }];
      if (role === 'abm-assistant') return [{ id: '3', firstName: 'Carol', email: null, ...blank }];
      if (role === 'contact') return [{ id: '4', firstName: 'Dave', email: 'dave@x.com', ...blank }];
      if (role === 'promoter') return [{ id: '5', firstName: 'Erin', email: null, ...blank }];
      return [];
    });

    const result = await getRowData('Alpha');

    expect(mockGetNucleusWorkers).toHaveBeenCalledWith('Alpha', 'accompanier');
    expect(mockGetNucleusWorkers).toHaveBeenCalledWith('Alpha', 'protagonist');
    expect(mockGetNucleusWorkers).toHaveBeenCalledWith('Alpha', 'abm-assistant');
    expect(mockGetNucleusWorkers).toHaveBeenCalledWith('Alpha', 'contact');
    expect(mockGetNucleusWorkers).toHaveBeenCalledWith('Alpha', 'promoter');
    expect(result?.accompanierNames).toEqual([{ id: '1', name: 'Alice', email: null }]);
    expect(result?.protagonistNames).toEqual([{ id: '2', name: 'Bob', email: null }]);
    expect(result?.abmAssistantNames).toEqual([{ id: '3', name: 'Carol', email: null }]);
    expect(result?.contactNames).toEqual([{ id: '4', name: 'Dave', email: 'dave@x.com' }]);
    expect(result?.promoterNames).toEqual([{ id: '5', name: 'Erin', email: null }]);
    expect('peopleCounts' in (result ?? {})).toBe(false);
  });

  test('passes through lastUpdated from cluster-notebook', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: '', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: { at: '2026-10-03T19:18:09-04:00', by: null },
      location: null,
    });

    const result = await getRowData('Alpha');

    expect(result?.lastUpdated).toEqual({ at: '2026-10-03T19:18:09-04:00', by: null });
  });

  test('maps the Overview card\'s nine SRP-synced fields onto the row (population plus the eight new ones)', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: 500, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: 10, inCommunityActivities: 20, protagonists: 3, devotionalHosts: 4,
      inEducationalActivities: 30, educationalFacilitators: 5, helpingOthers: 6, accompanying: 7,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: '', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const result = await getRowData('Alpha');

    expect(result?.row.totalPop).toBe('500');
    expect(result?.row.inConversation).toBe('10');
    expect(result?.row.inCommunityActivities).toBe('20');
    expect(result?.row.protagonists).toBe('3');
    expect(result?.row.devotionalHosts).toBe('4');
    expect(result?.row.inEducationalActivities).toBe('30');
    expect(result?.row.educationalFacilitators).toBe('5');
    expect(result?.row.helpingOthers).toBe('6');
    expect(result?.row.accompanying).toBe('7');
  });

  test('renders a null value for any of the nine fields as an empty string, not "null" or "0"', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: '', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const result = await getRowData('Alpha');

    expect(result?.row.inConversation).toBe('');
    expect(result?.row.protagonists).toBe('');
    expect(result?.row.devotionalHosts).toBe('');
    expect(result?.row.accompanying).toBe('');
  });

  test('maps location to locationName on the row, and passes through locationOptions for the cluster', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: { name: 'Main St Setting', type: 'SETTING' },
    });
    const options = [{ id: 'L1', name: 'Carrboro', settings: [{ name: 'Main St Setting', srpLinked: true, nuclei: ['Alpha'] }] }];
    mockGetLocationOptions.mockResolvedValue(options);

    const result = await getRowData('Alpha');

    expect(mockGetLocationOptions).toHaveBeenCalledWith('NC-215 Triangle');
    expect(result?.row.locationName).toBe('Main St Setting');
    expect(result?.row.locationType).toBe('SETTING');
    expect(result?.locationOptions).toEqual(options);
  });

  test('renders a null location as an empty locationName and locationType', async () => {
    mockGetActivitySummaries.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const result = await getRowData('Alpha');

    expect(result?.row.locationName).toBe('');
    expect(result?.row.locationType).toBe('');
  });

  test('srp.isHome comes from isHome (not inSrp); memberCount and namedCounts are passed through', async () => {
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null, parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null, location: null,
      isHome: true, inSrp: false, memberCount: 3, srpPlace: { id: 'P1', name: 'Carrboro' },
      namedCounts: NAMED, activityTotals: TOTALS,
    });

    const result = await getRowData('Alpha');

    expect(result?.srp.isHome).toBe(true);
    expect(result?.srp.inSrp).toBe(false);
    expect(result?.memberCount).toBe(3);
    // The (x) counts come from cluster-notebook as they are (owner 2026-11-27): no counting here.
    expect(result?.namedCounts).toEqual(NAMED);
    // So are the group activity totals, nulls kept as null.
    expect(result?.activityTotals).toEqual(TOTALS);
  });
});

describe('saveRowData', () => {
  beforeEach(() => vi.clearAllMocks());

  const baseFormData = {
    locality: 'Durham',
    activities: {
      ccs:  { act: '1', part: '2', fof: '3' },
      jygs: { act: '', part: '', fof: '' },
      scs:  { act: '', part: '', fof: '' },
      devotionals: { act: '5', part: '40', fof: '12' },
    },
  };

  test('maps identity.name to patch.name, trimmed', async () => {
    mockUpdateNucleus.mockResolvedValue(null as never);
    mockUpdateActivitySummary.mockResolvedValue(null);

    await saveRowData('Alpha', { identity: { name: ' Beta ' } });

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { name: 'Beta' });
  });

  test('maps identity.localityId to patch.localityId', async () => {
    mockUpdateNucleus.mockResolvedValue(null as never);
    mockUpdateActivitySummary.mockResolvedValue(null);

    await saveRowData('Alpha', { identity: { localityId: 'loc-1' } });

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { localityId: 'loc-1' });
  });

  test('maps identity.membersOnTypeChange alongside nucleusType', async () => {
    mockUpdateNucleus.mockResolvedValue(null as never);
    mockUpdateActivitySummary.mockResolvedValue(null);

    await saveRowData('Alpha', { identity: { nucleusType: 'Neighborhood', membersOnTypeChange: 'MOVE_IN' } });

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { nucleusType: 'Neighborhood', membersOnTypeChange: 'MOVE_IN' });
  });

  test('ignores a blank identity.name', async () => {
    await saveRowData('Alpha', { identity: { name: '  ' } });

    expect(mockUpdateNucleus).not.toHaveBeenCalled();
  });

  test('writes all four activity rollups via cluster-notebook', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);

    await saveRowData('Alpha', baseFormData);

    expect(mockUpdateActivitySummary).toHaveBeenCalledWith('Alpha', 'CHILDRENS_CLASS', { number: 1, participants: 2, participantsFof: 3 });
    expect(mockUpdateActivitySummary).toHaveBeenCalledWith('Alpha', 'JUNIOR_YOUTH_GROUP', { number: null, participants: null, participantsFof: null });
    expect(mockUpdateActivitySummary).toHaveBeenCalledWith('Alpha', 'STUDY_CIRCLE', { number: null, participants: null, participantsFof: null });
    expect(mockUpdateActivitySummary).toHaveBeenCalledWith('Alpha', 'DEVOTIONAL_GATHERING', { number: 5, participants: 40, participantsFof: 12 });
  });

  test('sends null fields to cluster-notebook when devotionals values are blank', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);

    const formData = { ...baseFormData, activities: { ...baseFormData.activities, devotionals: { act: '', part: '', fof: '' } } };
    await saveRowData('Alpha', formData);

    expect(mockUpdateActivitySummary).toHaveBeenCalledWith('Alpha', 'DEVOTIONAL_GATHERING', {
      number: null, participants: null, participantsFof: null,
    });
  });

  test('omits a sub-field entirely from the cluster-notebook write when the activity fragment does not include it', async () => {
    // cluster-notebook's updateActivitySummary resolver distinguishes an omitted
    // field (left alone, via their strawberry.UNSET sentinel) from an explicit null
    // (a real clear) -- confirmed with cluster-notebook directly, 2026-10-03, after
    // their audit log caught an earlier version of this code defaulting a missing
    // sub-field to null and silently wiping it. A caller that submits a partial
    // {act} object (without part/fof) must leave the other two untouched, not clear
    // them -- this is what lets DetailView.tsx's per-sub-field blur send just the
    // one field that actually changed.
    mockUpdateActivitySummary.mockResolvedValue(null);

    const formData = { activities: { ...baseFormData.activities, devotionals: { act: '12' } } };
    await saveRowData('Alpha', formData);

    expect(mockUpdateActivitySummary).toHaveBeenCalledWith('Alpha', 'DEVOTIONAL_GATHERING', { number: 12 });
  });

  test('strips commas before sending devotionals counts to cluster-notebook', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);

    const formData = { ...baseFormData, activities: { ...baseFormData.activities, devotionals: { act: '1,200', part: '900', fof: '0' } } };
    await saveRowData('Alpha', formData);

    expect(mockUpdateActivitySummary).toHaveBeenCalledWith('Alpha', 'DEVOTIONAL_GATHERING', {
      number: 1200, participants: 900, participantsFof: 0,
    });
  });

  test('propagates a cluster-notebook write failure instead of reporting success', async () => {
    mockUpdateActivitySummary.mockRejectedValue(new Error('cluster-notebook has no nucleus named "Alpha" — activity summary not saved'));

    await expect(saveRowData('Alpha', baseFormData)).rejects.toThrow('cluster-notebook has no nucleus named "Alpha"');
  });

  test('writes stage/locality/makeup via cluster-notebook', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: 'Advanced/5', locality: 'Durham', populationMakeup: 'Students',
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = { ...baseFormData, stage: 'Advanced/5', locality: 'Durham', makeup: 'Students' };
    await saveRowData('Alpha', formData);

    // locality is intentionally absent here even though formData has it: cluster-notebook
    // removed NucleusPatch.locality 2026-09-13 (now read-only, derived from Nucleus.location).
    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', {
      stage: 'Advanced/5', populationMakeup: 'Students',
    });
  });

  test('writes population/households/connected* via cluster-notebook', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: 500, households: 120, connectedPopulation: 80, connectedHouseholds: 30,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = { ...baseFormData, totalPop: '500', totalHH: '120', indNum: '80', hhNum: '30' };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', {
      population: 500, households: 120, connectedPopulation: 80, connectedHouseholds: 30,
    });
  });

  test('writes the Overview card\'s eight new fields via cluster-notebook', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: 10, inCommunityActivities: 20, protagonists: 3, devotionalHosts: 4,
      inEducationalActivities: 30, educationalFacilitators: 5, helpingOthers: 6, accompanying: 7,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = {
      ...baseFormData,
      inConversation: '10', inCommunityActivities: '20', protagonists: '3', devotionalHosts: '4',
      inEducationalActivities: '30', educationalFacilitators: '5', helpingOthers: '6', accompanying: '7',
    };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', {
      inConversation: 10, inCommunityActivities: 20, protagonists: 3, devotionalHosts: 4,
      inEducationalActivities: 30, educationalFacilitators: 5, helpingOthers: 6, accompanying: 7,
    });
  });

  test('sends null, not 0, for a blanked-out field among the Overview card\'s eight new ones', async () => {
    // Explicit requirement from cluster-notebook, 2026-10-07: null means "not
    // recorded", a real, distinct value from 0 -- a blank input must stay blank.
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = { ...baseFormData, protagonists: '' };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { protagonists: null });
  });

  test('writes presence/gatherings as tri-state booleans via cluster-notebook', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: true, socialActionDescription: 'Cleanup drive', hasCommunityGatherings: false, communityGatheringDescription: '',
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = {
      ...baseFormData,
      presence: 'Yes', notesPresence: 'Cleanup drive',
      gatherings: 'No', notesGatherings: '',
    };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', {
      hasSocialAction: true, socialActionDescription: 'Cleanup drive',
      hasCommunityGatherings: false, communityGatheringDescription: '',
    });
  });

  test('writes narrative via cluster-notebook', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: 'A growing community of practice.',
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = { ...baseFormData, narrative: 'A growing community of practice.' };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', {
      narrative: 'A growing community of practice.',
    });
  });

  test('never patches nucleus/grouping/cluster/pg/clusterCode -- read-only, derived, or no rename support', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue(null);

    const formData = {
      ...baseFormData,
      // "Renamed" simulates an attempted rename via the (now read-only) Nucleus field --
      // cluster-notebook has no rename mutation, so this must never reach the patch either,
      // or the app would show a name the picker/cluster-notebook doesn't recognize.
      identity: {
        nucleus: 'Renamed', parentNucleus: 'Chapelboro', grouping: 'NC Eastern',
        cluster: 'NC-215 Triangle', pg: 'M3', clusterCode: 'NC-215', nucleusType: 'Neighborhood',
      },
    };
    await saveRowData('Alpha', formData);

    const patch = mockUpdateNucleus.mock.calls[0][1];
    expect(patch).not.toHaveProperty('nucleus');
    expect(patch).not.toHaveProperty('grouping');
    expect(patch).not.toHaveProperty('cluster');
    expect(patch).not.toHaveProperty('pg');
    expect(patch).not.toHaveProperty('clusterCode');
    // nucleusType/parentNucleusName ARE valid patch fields -- confirmed separately below.
    expect(patch).toEqual({ nucleusType: 'Neighborhood', parentNucleusName: 'Chapelboro' });
  });

  test('writes nucleusType via cluster-notebook', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: 'Network',
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = {
      ...baseFormData,
      identity: { nucleus: 'Alpha', nucleusType: 'Network' },
    };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', {
      nucleusType: 'Network',
    });
  });

  test('does not patch nucleusType when a save includes other identity fields but omits it', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: 'Advanced/5', locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    // identity present (admin save), but nucleusType/parentNucleus specifically omitted from it.
    const formData = {
      ...baseFormData,
      stage: 'Advanced/5',
      identity: { nucleus: 'Alpha' },
    };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { stage: 'Advanced/5' });
  });

  test('writes parentNucleusName via cluster-notebook when identity.parentNucleus is set', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: { name: 'Chapelboro' },
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = { ...baseFormData, identity: { nucleus: 'Alpha', parentNucleus: 'Chapelboro' } };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { parentNucleusName: 'Chapelboro' });
  });

  test('clears parentNucleusName (sends explicit null) when identity.parentNucleus is emptied', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = { ...baseFormData, identity: { nucleus: 'Alpha', parentNucleus: '' } };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { parentNucleusName: null });
  });

  test('writes locationName via cluster-notebook when identity.location is set', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: { name: 'Main St Setting', type: 'SETTING' },
    });

    const formData = { ...baseFormData, identity: { nucleus: 'Alpha', location: 'Main St Setting' } };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { locationName: 'Main St Setting' });
  });

  test('clears locationName (sends explicit null) when identity.location is emptied', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = { ...baseFormData, identity: { nucleus: 'Alpha', location: '' } };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { locationName: null });
  });

  test('maps a never-touched presence/gatherings value to null, not false', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData = { ...baseFormData, presence: '', gatherings: '' };
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', {
      hasSocialAction: null, hasCommunityGatherings: null,
    });
  });

  test('omits patch fields the caller did not provide, rather than sending them as blank', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: 'Advanced/5', locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null,
      nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const formData: Record<string, unknown> = { ...baseFormData, stage: 'Advanced/5' };
    delete formData.makeup;
    await saveRowData('Alpha', formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { stage: 'Advanced/5' });
  });

  test('does not call updateNucleus when no cluster-notebook-backed nucleus field is present', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);

    // baseFormData's own `locality` is never patchable (read-only, derived on
    // cluster-notebook's side) — plain baseFormData alone shouldn't trigger a call.
    await saveRowData('Alpha', baseFormData);

    expect(mockUpdateNucleus).not.toHaveBeenCalled();
  });

  test('returns fresh activities (including server-recomputed isOverridden) when activities were part of the save', async () => {
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockGetActivitySummaries.mockResolvedValue({
      childrensClasses: { number: 3, participants: null, participantsFof: null, isOverridden: true, facilitators: null, facilitatorNames: null },
      juniorYouthGroups: null, studyCircles: null, devotionalGathering: null,
    });

    const result = await saveRowData('Alpha', baseFormData);

    // Fetched AFTER the writes settle, not derived from what we sent -- cluster-notebook
    // recomputes isOverridden server-side, so the client can't know the new value otherwise.
    expect(mockGetActivitySummaries).toHaveBeenCalledWith('Alpha');
    expect(result.activities?.ccs).toEqual({ act: '3', part: '', fof: '', isOverridden: true });
  });

  test('omits activities from the result when the save did not touch any activity type', async () => {
    mockUpdateNucleus.mockResolvedValue({
      stage: 'Advanced/5', locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    const result = await saveRowData('Alpha', { stage: 'Advanced/5' });

    expect(mockGetActivitySummaries).not.toHaveBeenCalled();
    expect(result.activities).toBeUndefined();
  });

  test('reuses updateNucleus\'s own lastUpdated when the save only touched nucleus fields, skipping a fresh read', async () => {
    // Confirmed with cluster-notebook 2026-10-04: updateNucleus returns a Nucleus,
    // and its lastUpdated field resolves AFTER the mutation commits (same
    // transaction), so this response is already accurate -- no need to spend an
    // extra round trip re-reading it when it's the only write this save made.
    mockUpdateNucleus.mockResolvedValue({
      stage: 'Advanced/5', locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: { at: '2026-10-04T10:36:04-04:00', by: 'Cee Esso' },
      location: null,
    });

    const result = await saveRowData('Alpha', { stage: 'Advanced/5' });

    expect(mockGetNucleusFields).not.toHaveBeenCalled();
    expect(result.lastUpdated).toEqual({ at: '2026-10-04T10:36:04-04:00', by: 'Cee Esso' });
  });

  test('returns a fresh lastUpdated read from cluster-notebook when activities were touched', async () => {
    // Real, persisted data from cluster-notebook's audit log (confirmed 2026-10-04),
    // aggregated across the nucleus and all four activity summaries -- not derivable
    // from anything we sent (updateActivitySummary's own response has no lastUpdated
    // at all -- it returns ActivitySummary, not Nucleus), so this always comes from
    // a fresh read.
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: { at: '2026-10-04T10:00:00-04:00', by: 'Michael Kalantar' },
      location: null,
    });

    const result = await saveRowData('Alpha', baseFormData);

    expect(mockGetNucleusFields).toHaveBeenCalledWith('Alpha');
    expect(result.lastUpdated).toEqual({ at: '2026-10-04T10:00:00-04:00', by: 'Michael Kalantar' });
  });

  test('still does a fresh lastUpdated read when a nucleus-field write ran alongside an activity write', async () => {
    // The subtle case: updateNucleus's own response is accurate for ITS OWN
    // transaction, but a concurrently-running activity write could settle a moment
    // later -- so its response can't be trusted as "the newest thing" when
    // something else wrote at the same time. updateNucleus's own lastUpdated here
    // is deliberately a DIFFERENT (older) value than the fresh read's, so this test
    // fails if the code ever takes the shortcut in this combined case.
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue({
      stage: 'Advanced/5', locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: { at: '2026-10-04T09:00:00-04:00', by: 'Stale Response' },
      location: null,
    });
    mockGetNucleusFields.mockResolvedValue({
      stage: 'Advanced/5', locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: { at: '2026-10-04T10:00:00-04:00', by: 'Michael Kalantar' },
      location: null,
    });

    const formData = { ...baseFormData, stage: 'Advanced/5' };
    const result = await saveRowData('Alpha', formData);

    expect(mockGetNucleusFields).toHaveBeenCalledWith('Alpha');
    expect(result.lastUpdated).toEqual({ at: '2026-10-04T10:00:00-04:00', by: 'Michael Kalantar' });
  });
});

describe('createRowData', () => {
  beforeEach(() => vi.clearAllMocks());

  const baseCreateFormData = {
    identity: { nucleus: 'Riverside', cluster: 'NC-215 Triangle' },
    activities: {
      ccs:  { act: '', part: '', fof: '' },
      jygs: { act: '', part: '', fof: '' },
      scs:  { act: '', part: '', fof: '' },
      devotionals: { act: '', part: '', fof: '' },
    },
  };

  test('creates via cluster-notebook', async () => {
    mockCreateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });

    await createRowData(baseCreateFormData);

    expect(mockCreateNucleus).toHaveBeenCalledWith('Riverside', 'NC-215 Triangle', undefined, undefined);
  });

  test('with srpLocality passes it to createNucleus and sends no locationName', async () => {
    mockCreateNucleus.mockResolvedValue({
      lastUpdated: null,
    } as never);

    await createRowData({
      identity: { nucleus: 'Alpha', cluster: 'NC-1 Test', srpLocality: 'Elm Locality', location: 'Ignored' },
    });

    expect(mockCreateNucleus).toHaveBeenCalledWith('Alpha', 'NC-1 Test', 'Elm Locality', undefined);
    expect(mockUpdateNucleus).not.toHaveBeenCalled();
  });

  test('a child is created under its parent in the one call, with no parent patch after', async () => {
    mockCreateNucleus.mockResolvedValue({ lastUpdated: null } as never);
    mockUpdateNucleus.mockResolvedValue(null);

    await createRowData({ identity: { nucleus: 'Alpha', cluster: 'NC-1 Test', parentNucleusId: 'p-1', localityId: 'loc-1', nucleusType: 'Neighborhood' } });

    expect(mockCreateNucleus).toHaveBeenCalledWith('Alpha', 'NC-1 Test', undefined, 'p-1');
    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', { localityId: 'loc-1', nucleusType: 'Neighborhood' });
  });

  test('when the follow-up write fails, the nucleus still counts as created and says what was not saved', async () => {
    mockCreateNucleus.mockResolvedValue({ lastUpdated: { at: '2026-10-04T10:00:00-04:00', by: 'Ana Test' } } as never);
    mockUpdateNucleus.mockRejectedValue(new Error('boom'));

    const result = await createRowData({ identity: { nucleus: 'Alpha', cluster: 'NC-1 Test', localityId: 'loc-1', nucleusType: 'Neighborhood' } });

    expect(result.success).toBe(true);
    expect(result.notice).toBe('Alpha was created, but the place and type were not saved. Set them below.');
  });

  test('a failure creating the nucleus itself still throws', async () => {
    mockCreateNucleus.mockRejectedValue(new Error('boom'));
    await expect(createRowData({ identity: { nucleus: 'Alpha', cluster: 'NC-1 Test' } })).rejects.toThrow('boom');
  });

  test('without SRP, sends location and nucleusType Neighborhood in the follow-up patch', async () => {
    mockCreateNucleus.mockResolvedValue({ lastUpdated: null } as never);
    mockUpdateNucleus.mockResolvedValue(null);

    await createRowData({
      identity: { nucleus: 'Alpha', cluster: 'NC-1 Test', location: 'Elm Locality', nucleusType: 'Neighborhood' },
    });

    expect(mockCreateNucleus).toHaveBeenCalledWith('Alpha', 'NC-1 Test', undefined, undefined);
    expect(mockUpdateNucleus).toHaveBeenCalledWith('Alpha', expect.objectContaining({ nucleusType: 'Neighborhood' }));
    expect(mockUpdateNucleus.mock.calls[0][1]).toHaveProperty('locationName', 'Elm Locality');
  });

  test('throws when nucleus name is missing', async () => {
    await expect(createRowData({ identity: { cluster: 'NC-215 Triangle' } }))
      .rejects.toThrow('Nucleus name is required');
    expect(mockCreateNucleus).not.toHaveBeenCalled();
  });

  test('throws when cluster is missing', async () => {
    await expect(createRowData({ identity: { nucleus: 'Riverside' } }))
      .rejects.toThrow('Cluster is required');
    expect(mockCreateNucleus).not.toHaveBeenCalled();
  });

  test('lets a NAME_TAKEN coded error from cluster-notebook propagate', async () => {
    const err = new ClusterNotebookCodedError("cluster-notebook GraphQL error: A nucleus named 'Riverside' is taken.", 'NAME_TAKEN', "A nucleus named 'Riverside' is taken.");
    mockCreateNucleus.mockRejectedValue(err);

    await expect(createRowData(baseCreateFormData)).rejects.toBe(err);
  });

  test('throws a BAD_CLUSTER-coded error when the cluster name is not found', async () => {
    mockCreateNucleus.mockResolvedValue(null);

    let caught: unknown;
    try {
      await createRowData(baseCreateFormData);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(Error);
    expect((caught as { code?: string }).code).toBe('BAD_CLUSTER');
  });

  test('pushes activity and nucleus-patch writes through cluster-notebook, same as saveRowData', async () => {
    mockCreateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });
    mockUpdateActivitySummary.mockResolvedValue(null);
    mockUpdateNucleus.mockResolvedValue(null);

    const formData = {
      ...baseCreateFormData,
      stage: 'Initial/2',
      activities: { ...baseCreateFormData.activities, ccs: { act: '1', part: '2', fof: '3' } },
    };
    await createRowData(formData);

    expect(mockUpdateActivitySummary).toHaveBeenCalledWith('Riverside', 'CHILDRENS_CLASS', { number: 1, participants: 2, participantsFof: 3 });
    expect(mockUpdateNucleus).toHaveBeenCalledWith('Riverside', { stage: 'Initial/2' });
  });

  test('pushes parentNucleusName through cluster-notebook when identity.parentNucleus is set', async () => {
    mockCreateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: { name: 'Chapelboro' },
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });
    mockUpdateNucleus.mockResolvedValue(null);

    const formData = { ...baseCreateFormData, identity: { ...baseCreateFormData.identity, parentNucleus: 'Chapelboro' } };
    await createRowData(formData);

    expect(mockUpdateNucleus).toHaveBeenCalledWith('Riverside', { parentNucleusName: 'Chapelboro' });
  });

  test('returns a fresh lastUpdated read, not createNucleus\'s own (potentially stale) snapshot', async () => {
    // createNucleus's own response only reflects the creation moment -- stale
    // relative to any activity/nucleus-patch writes that ran after it. Its own
    // lastUpdated is null here deliberately, to prove the result comes from the
    // later fresh read, not from echoing this one back.
    mockCreateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });
    mockGetNucleusFields.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: { at: '2026-10-04T10:05:00-04:00', by: 'Michael Kalantar' },
      location: null,
    });

    const result = await createRowData(baseCreateFormData);

    expect(mockGetNucleusFields).toHaveBeenCalledWith('Riverside');
    expect(result.lastUpdated).toEqual({ at: '2026-10-04T10:05:00-04:00', by: 'Michael Kalantar' });
  });

  test('reuses updateNucleus\'s own lastUpdated when the create only touched nucleus fields besides identity, skipping a fresh read', async () => {
    // Same reasoning as saveRowData's equivalent test -- updateNucleus's own
    // response is already accurate (confirmed with cluster-notebook 2026-10-04), so
    // no need for a separate read when it's the only write that ran after creation.
    mockCreateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: null,
      location: null,
    });
    mockUpdateNucleus.mockResolvedValue({
      stage: 'Initial/2', locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: { at: '2026-10-04T10:36:04-04:00', by: 'Cee Esso' },
      location: null,
    });

    const formData = { identity: baseCreateFormData.identity, stage: 'Initial/2' };
    const result = await createRowData(formData);

    expect(mockGetNucleusFields).not.toHaveBeenCalled();
    expect(result.lastUpdated).toEqual({ at: '2026-10-04T10:36:04-04:00', by: 'Cee Esso' });
  });

  test('reuses createNucleus\'s own lastUpdated when nothing else was written (bare identity-only create)', async () => {
    // Nothing ran after createNucleus itself -- its own response, already in hand,
    // is the freshest thing there is. No second write, and no read, needed.
    mockCreateNucleus.mockResolvedValue({
      stage: null, locality: null, populationMakeup: null,
      population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
      inConversation: null, inCommunityActivities: null, protagonists: null, devotionalHosts: null,
      inEducationalActivities: null, educationalFacilitators: null, helpingOthers: null, accompanying: null,
      hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
      narrative: null, nucleusType: null,
      parentNucleus: null,
      cluster: { name: 'NC-215 Triangle', groupOfClusters: null, growthMilestone: null, auxiliaryBoardMembers: null },
      lastUpdated: { at: '2026-10-04T10:40:00-04:00', by: 'Michael Kalantar' },
      location: null,
    });

    const result = await createRowData({ identity: baseCreateFormData.identity });

    expect(mockUpdateNucleus).not.toHaveBeenCalled();
    expect(mockGetNucleusFields).not.toHaveBeenCalled();
    expect(result.lastUpdated).toEqual({ at: '2026-10-04T10:40:00-04:00', by: 'Michael Kalantar' });
  });
});

describe('deleteRowData', () => {
  beforeEach(() => vi.clearAllMocks());

  test('delegates entirely to cluster-notebook', async () => {
    mockDeleteNucleus.mockResolvedValue(true);

    const result = await deleteRowData('Alpha');

    expect(mockDeleteNucleus).toHaveBeenCalledWith('Alpha');
    expect(result).toBe(true);
  });

  test('returns false for a name that no longer has an active nucleus (idempotent delete)', async () => {
    mockDeleteNucleus.mockResolvedValue(false);

    const result = await deleteRowData('Nonexistent');

    expect(result).toBe(false);
  });
});

describe('facilitatorsFromClusterNotebook', () => {
  const blank: ActivitySummary = { number: null, participants: null, participantsFof: null, isOverridden: false, facilitators: null, facilitatorNames: null };

  test('returns empty string when summaries is null', () => {
    expect(facilitatorsFromClusterNotebook(null)).toBe('');
  });

  test('combines distinct non-empty facilitatorNames across all four activity types', () => {
    const result = facilitatorsFromClusterNotebook({
      childrensClasses: { ...blank, facilitatorNames: 'Alice' },
      juniorYouthGroups: { ...blank, facilitatorNames: 'Bob' },
      studyCircles: { ...blank, facilitatorNames: null },
      devotionalGathering: { ...blank, facilitatorNames: '' },
    });
    expect(result).toBe('Alice; Bob');
  });

  test('dedupes identical facilitatorNames across activity types', () => {
    const result = facilitatorsFromClusterNotebook({
      childrensClasses: { ...blank, facilitatorNames: 'Alice, Bob' },
      juniorYouthGroups: { ...blank, facilitatorNames: 'Alice, Bob' },
      studyCircles: null,
      devotionalGathering: null,
    });
    expect(result).toBe('Alice, Bob');
  });

  test('returns empty string when no activity type has facilitatorNames', () => {
    const result = facilitatorsFromClusterNotebook({
      childrensClasses: blank, juniorYouthGroups: null, studyCircles: null, devotionalGathering: null,
    });
    expect(result).toBe('');
  });
});

describe('facilitatorsCountFromClusterNotebook', () => {
  const blank: ActivitySummary = { number: null, participants: null, participantsFof: null, isOverridden: false, facilitators: null, facilitatorNames: null };

  test('returns empty string when summaries is null', () => {
    expect(facilitatorsCountFromClusterNotebook(null)).toBe('');
  });

  test('sums facilitators across all four activity types', () => {
    const result = facilitatorsCountFromClusterNotebook({
      childrensClasses: { ...blank, facilitators: 2 },
      juniorYouthGroups: { ...blank, facilitators: 1 },
      studyCircles: { ...blank, facilitators: null },
      devotionalGathering: { ...blank, facilitators: 3 },
    });
    expect(result).toBe('6');
  });

  test('returns empty string when no activity type has a facilitators count', () => {
    const result = facilitatorsCountFromClusterNotebook({
      childrensClasses: blank, juniorYouthGroups: null, studyCircles: null, devotionalGathering: null,
    });
    expect(result).toBe('');
  });
});
