import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { createNucleus, deleteNucleus, getActivitySummaries, getAllNuclei, getClusters, getLocationOptions, getNucleusBoundaries, getNucleusCounts, getNucleusFields, getPersonNuclei, pushNucleusToSrp, updateActivitySummary, updateNucleus } from './nuclei';
import { ClusterNotebookCodedError, ClusterNotebookForbiddenError } from './request';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

describe('getAllNuclei', () => {
  test("asks only for what Home uses (#191) and returns the list as given", async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        nuclei: [
          {
            name: 'Alpha', stage: 'Initial/2', locality: 'Elmwood', nucleusType: 'Neighborhood',
            cluster: { name: 'XX-001 Cluster A', groupOfClusters: 'NC Eastern' },
            parentName: 'Nucleus A',
            myPermissions: { canRead: true, canWrite: true, canChangeIdentity: false, canDelete: false, canAssignRoles: true, assignableRoles: ['accompanier'] },
          },
          {
            name: 'Beta', stage: null, locality: null, nucleusType: null,
            cluster: { name: 'NC-330 Foothills', groupOfClusters: null },
            parentName: null,
            myPermissions: { canRead: true, canWrite: false, canChangeIdentity: false, canDelete: false, canAssignRoles: false, assignableRoles: [] },
          },
        ],
      },
    }));

    const result = await getAllNuclei();

    expect(result[0].cluster).toEqual({ name: 'XX-001 Cluster A', groupOfClusters: 'NC Eastern' });
    expect(result[0].parentName).toBe('Nucleus A');
    expect(result[1].cluster.groupOfClusters).toBeNull();
    expect(result[1].parentName).toBeNull();
    expect(result[0].myPermissions).toEqual({ canRead: true, canWrite: true, canChangeIdentity: false, canDelete: false, canAssignRoles: true, assignableRoles: ['accompanier'] });
    expect(result[1].myPermissions.canWrite).toBe(false);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('id name stage locality nucleusType');
    expect(q).toContain('cluster { name groupOfClusters }');
    expect(q).toMatch(/\bparentName\b/);
    expect(q).not.toContain('parentNucleus');
    expect(q).toContain('myPermissions { canRead canWrite canChangeIdentity canDelete canAssignRoles assignableRoles }');
    expect(q).toContain('inSrp srpAction { action status srpChanged }');
    // The Home card's number (#292): just these two named counts, batched by cluster-notebook (their #253).
    expect(q).toContain('namedCounts { devotionalHosts educationalFacilitators }');
    for (const unused of ['devotionalGathering', 'childrensClasses', 'juniorYouthGroups', 'studyCircles', 'populationMakeup',
      'growthMilestone', 'auxiliaryBoardMembers', 'srpName', 'requestedAt', 'individuals', 'createableEntityTypes']) {
      expect(q).not.toContain(unused);
    }
    // The list leaves out the Overview estimates and the other named counts: nothing on the home page reads them.
    expect(body.query).not.toContain('inConversation');
    expect(body.query).not.toContain('protagonists');
  });

  test('returns an empty array when there are no nuclei', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nuclei: [] } }));

    const result = await getAllNuclei();

    expect(result).toEqual([]);
  });

  test('throws when the request fails', async () => {
    mockFetch.mockResolvedValue(jsonResponse({}, false, 500));

    await expect(getAllNuclei()).rejects.toThrow('cluster-notebook request failed: 500');
  });
});

describe('getClusters', () => {
  test('returns each cluster\'s name and myPermissions', async () => {
    const createPermissions = { canRead: true, canWrite: false, canChangeIdentity: false, canDelete: false, canAssignRoles: false, assignableRoles: [], createableEntityTypes: ['nucleus', 'setting', 'individual'] };
    const readOnlyPermissions = { canRead: true, canWrite: false, canChangeIdentity: false, canDelete: false, canAssignRoles: false, assignableRoles: [], createableEntityTypes: [] };
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        clusters: [
          { name: 'XX-001 Cluster A', myPermissions: createPermissions },
          { name: 'NC-330 Foothills', myPermissions: readOnlyPermissions },
        ],
      },
    }));

    const result = await getClusters();

    expect(result).toEqual([
      { name: 'XX-001 Cluster A', myPermissions: createPermissions },
      { name: 'NC-330 Foothills', myPermissions: readOnlyPermissions },
    ]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    // Mirrors Nucleus.myPermissions -- added 2026-10-05 so "+Add nucleus" (and
    // CreateNucleusModal's cluster dropdown) can be gated on createableEntityTypes
    // without a separate per-cluster round trip.
    expect(body.query).toContain('clusters { name myPermissions {');
  });

  test('returns an empty array when there are no clusters', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { clusters: [] } }));

    const result = await getClusters();

    expect(result).toEqual([]);
  });
});

describe('createNucleus', () => {
  test('sends name and clusterName, returns the created nucleus fields', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        createNucleus: {
          stage: null, locality: null, populationMakeup: null,
          population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
          hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
          narrative: null, nucleusType: null,
          cluster: { name: 'XX-001 Cluster A', groupOfClusters: 'NC Eastern', growthMilestone: 'IPG Embracing Large Numbers', auxiliaryBoardMembers: null },
        },
      },
    }));

    const result = await createNucleus('Juniper Gardens', 'XX-001 Cluster A');

    expect(result?.cluster.name).toBe('XX-001 Cluster A');
    expect(result?.stage).toBeNull();
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Juniper Gardens', clusterName: 'XX-001 Cluster A' });
  });

  test('returns null when the cluster name is not found', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { createNucleus: null } }));

    const result = await createNucleus('Juniper Gardens', 'Nonexistent Cluster');

    expect(result).toBeNull();
  });

  test('throws (does not return null) when the name is already taken', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      errors: [{ message: "A nucleus named 'Juniper Gardens' already exists." }],
    }));

    await expect(createNucleus('Juniper Gardens', 'XX-001 Cluster A')).rejects.toThrow('already exists');
  });
});

describe('deleteNucleus', () => {
  test('sends the name and returns true on success', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { deleteNucleus: true } }));

    const result = await deleteNucleus('Riverside');

    expect(result).toBe(true);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Riverside' });
    expect(body.query).toContain('deleteNucleus(name: $name)');
  });

  test('returns false for a name with no active nucleus (never existed or already deleted)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { deleteNucleus: false } }));

    const result = await deleteNucleus('Nonexistent');

    expect(result).toBe(false);
  });

  test('throws when the request fails', async () => {
    mockFetch.mockResolvedValue(jsonResponse({}, false, 500));

    await expect(deleteNucleus('Riverside')).rejects.toThrow('cluster-notebook request failed: 500');
  });
});

describe('getNucleusFields', () => {
  test('returns stage/locality/populationMakeup for the nucleus', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: { nucleus: { stage: 'Advanced/5', locality: 'Locality B', populationMakeup: 'Students' } },
    }));

    const result = await getNucleusFields('Alpha');

    expect(result).toEqual({ stage: 'Advanced/5', locality: 'Locality B', populationMakeup: 'Students' });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Alpha' });
  });

  test('asks for populationSource, where an imported population came from (cluster-notebook #269)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { population: 812, populationSource: 'ACS 5-year estimate 2020-2024' } } }));

    const result = await getNucleusFields('Alpha');

    expect(result?.populationSource).toBe('ACS 5-year estimate 2020-2024');
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toMatch(/\bpopulationSource\b/);
  });

  test('asks for the census import fields: householdsSource, populationMakeupSource, areaSqMi (cluster-notebook #286); not areaSource', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { householdsSource: 'ACS B11001', populationMakeupSource: 'ACS', areaSqMi: 0.42 } } }));

    const result = await getNucleusFields('Alpha');

    expect(result).toMatchObject({ householdsSource: 'ACS B11001', populationMakeupSource: 'ACS', areaSqMi: 0.42 });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    for (const f of ['householdsSource', 'populationMakeupSource', 'areaSqMi']) expect(body.query).toMatch(new RegExp(`\\b${f}\\b`));
    // The Map card no longer says how the area was measured (owner, 2026-12-13).
    expect(body.query).not.toMatch(/\bareaSource\b/);
  });

  test('returns null when the nucleus is not found', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));

    const result = await getNucleusFields('Nonexistent');

    expect(result).toBeNull();
  });

  test('requests and returns the nested cluster fields (read-only, no mutation)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        nucleus: {
          stage: null, locality: null, populationMakeup: null,
          cluster: {
            name: 'XX-001 Cluster A', groupOfClusters: 'NC Eastern', growthMilestone: 'IPG Embracing Large Numbers',
            auxiliaryBoardMembers: 'Pat Doe (Propagation), Sam Roe (Protection)',
          },
        },
      },
    }));

    const result = await getNucleusFields('Alpha');

    expect(result?.cluster).toEqual({
      name: 'XX-001 Cluster A', groupOfClusters: 'NC Eastern', growthMilestone: 'IPG Embracing Large Numbers',
      auxiliaryBoardMembers: 'Pat Doe (Propagation), Sam Roe (Protection)',
    });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('cluster { name groupOfClusters growthMilestone auxiliaryBoardMembers }');
  });

  test('returns population/households/connected* fields', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        nucleus: {
          stage: null, locality: null, populationMakeup: null,
          population: 500, households: 120, connectedPopulation: 80, connectedHouseholds: 30,
        },
      },
    }));

    const result = await getNucleusFields('Alpha');

    expect(result).toEqual({
      stage: null, locality: null, populationMakeup: null,
      population: 500, households: 120, connectedPopulation: 80, connectedHouseholds: 30,
    });
  });

  test('requests and returns the parentName field (pocket grouping, null when unset)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        nucleus: {
          stage: null, locality: null, populationMakeup: null,
          parentName: 'Nucleus A',
        },
      },
    }));

    const result = await getNucleusFields('Alpha');

    expect(result?.parentName).toBe('Nucleus A');
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toMatch(/\bparentName\b/);
    expect(body.query).not.toContain('parentNucleus');
  });

  test('requests and returns the lastUpdated field (aggregated across the nucleus and its activity summaries)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        nucleus: {
          stage: null, locality: null, populationMakeup: null,
          lastUpdated: { at: '2026-10-03T19:18:09-04:00', by: null },
        },
      },
    }));

    const result = await getNucleusFields('Alpha');

    expect(result?.lastUpdated).toEqual({ at: '2026-10-03T19:18:09-04:00', by: null });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('lastUpdated { at by }');
  });

  test('requests and returns the Overview card\'s nine SRP-synced fields (population plus the eight new ones)', async () => {
    // Confirmed with cluster-notebook directly, 2026-10-07 -- hand-entered estimates,
    // synced both ways with SRP, deliberately independent of our role-assignment
    // lists (promoter/protagonist/accompanier workers).
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        nucleus: {
          stage: null, locality: null, populationMakeup: null,
          population: 500,
          inConversation: 10, inCommunityActivities: 20, protagonists: 3, devotionalHosts: 4,
          inEducationalActivities: 30, educationalFacilitators: 5, helpingOthers: 6, accompanying: 7,
        },
      },
    }));

    const result = await getNucleusFields('Alpha');

    expect(result).toMatchObject({
      population: 500,
      inConversation: 10, inCommunityActivities: 20, protagonists: 3, devotionalHosts: 4,
      inEducationalActivities: 30, educationalFacilitators: 5, helpingOthers: 6, accompanying: 7,
    });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('inConversation inCommunityActivities protagonists devotionalHosts inEducationalActivities educationalFacilitators helpingOthers accompanying');
  });

  test('requests and returns the raw location, distinct from derived locality/cluster', async () => {
    // Confirmed with cluster-notebook directly, 2026-10-08: locality/cluster are
    // both derived by walking up from this -- this is the one that distinguishes
    // "no location" from "location set to a Locality" from "...to a Setting".
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        nucleus: {
          stage: null, locality: null, populationMakeup: null,
          location: { name: 'Main St Setting', type: 'SETTING' },
        },
      },
    }));

    const result = await getNucleusFields('Alpha');

    expect(result?.location).toEqual({ name: 'Main St Setting', type: 'SETTING' });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('location { name type }');
  });

  test('selects isHome and memberCount, not srpPlace', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    await getNucleusFields('Alpha');
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toContain('isHome');
    expect(body.query).toContain('memberCount');
    expect(body.query).not.toContain('srpPlace');
  });
});

describe('getLocationOptions', () => {
  test('requests one cluster\'s localities and their settings, scoped by name', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        clusters: [{
          localities: [{
            id: 'L1', name: 'Locality A',
            settings: [
              { name: 'Main St Setting', srpLinked: true, nuclei: ['Alpha'] },
              { name: 'Oak Grove', srpLinked: false, nuclei: [] },
            ],
          }],
        }],
      },
    }));

    const result = await getLocationOptions('XX-001 Cluster A');

    expect(result).toEqual([{
      id: 'L1', name: 'Locality A',
      settings: [
        { name: 'Main St Setting', srpLinked: true, nuclei: ['Alpha'] },
        { name: 'Oak Grove', srpLinked: false, nuclei: [] },
      ],
    }]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ clusterName: 'XX-001 Cluster A' });
    expect(body.query).toContain('localities { id name settings { name srpLinked nuclei } }');
  });

  test('returns an empty array when the cluster has no readable localities', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { clusters: [{ localities: [] }] } }));

    const result = await getLocationOptions('XX-001 Cluster A');

    expect(result).toEqual([]);
  });

  test('returns an empty array when the cluster itself is not readable', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { clusters: [] } }));

    const result = await getLocationOptions('Nonexistent');

    expect(result).toEqual([]);
  });
});

describe('updateNucleus', () => {
  test('sends only the provided patch fields and returns the updated value', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: { updateNucleus: { stage: 'Advanced/5', locality: 'Elmwood', populationMakeup: 'Students' } },
    }));

    const result = await updateNucleus('Alpha', { stage: 'Advanced/5', populationMakeup: 'Students' });

    expect(result).toEqual({ stage: 'Advanced/5', locality: 'Elmwood', populationMakeup: 'Students' });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Alpha', patch: { stage: 'Advanced/5', populationMakeup: 'Students' } });
  });

  test('locality is not a valid patch field — cluster-notebook removed it 2026-09-13 (now read-only, derived)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      errors: [{ message: "Field 'locality' is not defined by type 'NucleusPatch'." }],
    }));

    // @ts-expect-error locality is intentionally not part of the patch type anymore
    await expect(updateNucleus('Alpha', { locality: 'Elmwood' })).rejects.toThrow("Field 'locality' is not defined");
  });

  test('omits patch fields the caller did not provide, rather than sending null', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: { updateNucleus: { stage: 'Advanced/5', locality: null, populationMakeup: null } },
    }));

    await updateNucleus('Alpha', { stage: 'Advanced/5' });

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables.patch).toEqual({ stage: 'Advanced/5' });
    expect('locality' in body.variables.patch).toBe(false);
    expect('populationMakeup' in body.variables.patch).toBe(false);
  });

  test('throws when the mutation returns null (no matching nucleus)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { updateNucleus: null } }));

    await expect(updateNucleus('Nonexistent', { stage: 'Advanced/5' })).rejects.toThrow('cluster-notebook has no nucleus named "Nonexistent"');
  });

  test('sends population/households/connected* fields, including explicit null to clear', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        updateNucleus: {
          stage: null, locality: null, populationMakeup: null,
          population: 500, households: 120, connectedPopulation: 80, connectedHouseholds: null,
        },
      },
    }));

    const result = await updateNucleus('Alpha', {
      population: 500, households: 120, connectedPopulation: 80, connectedHouseholds: null,
    });

    expect(result).toEqual({
      stage: null, locality: null, populationMakeup: null,
      population: 500, households: 120, connectedPopulation: 80, connectedHouseholds: null,
    });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables.patch).toEqual({
      population: 500, households: 120, connectedPopulation: 80, connectedHouseholds: null,
    });
  });

  test('sends the Overview card\'s eight new fields, including explicit null to clear', async () => {
    // Confirmed with cluster-notebook directly, 2026-10-07 -- same convention as
    // population/households/connected* above: null means "not recorded", a real,
    // explicit value to send, never defaulted away.
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        updateNucleus: {
          stage: null, locality: null, populationMakeup: null,
          inConversation: 10, inCommunityActivities: 20, protagonists: 3, devotionalHosts: null,
          inEducationalActivities: 30, educationalFacilitators: 5, helpingOthers: 6, accompanying: 7,
        },
      },
    }));

    const patch = {
      inConversation: 10, inCommunityActivities: 20, protagonists: 3, devotionalHosts: null,
      inEducationalActivities: 30, educationalFacilitators: 5, helpingOthers: 6, accompanying: 7,
    };
    await updateNucleus('Alpha', patch);

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables.patch).toEqual(patch);
  });

  test('sends locationName, including explicit null to clear', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: { updateNucleus: { stage: null, locality: null, populationMakeup: null, location: { name: 'Main St Setting', type: 'SETTING' } } },
    }));

    await updateNucleus('Alpha', { locationName: 'Main St Setting' });

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables.patch).toEqual({ locationName: 'Main St Setting' });
  });

  test('sends the tri-state social-action/gatherings booleans, including explicit false', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        updateNucleus: {
          stage: null, locality: null, populationMakeup: null,
          population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
          hasSocialAction: true, socialActionDescription: 'Cleanup drive', hasCommunityGatherings: false, communityGatheringDescription: null,
        },
      },
    }));

    const result = await updateNucleus('Alpha', {
      hasSocialAction: true, socialActionDescription: 'Cleanup drive', hasCommunityGatherings: false,
    });

    expect(result?.hasSocialAction).toBe(true);
    expect(result?.hasCommunityGatherings).toBe(false);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables.patch).toEqual({
      hasSocialAction: true, socialActionDescription: 'Cleanup drive', hasCommunityGatherings: false,
    });
    expect('communityGatheringDescription' in body.variables.patch).toBe(false);
  });

  test('sends the narrative field', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        updateNucleus: {
          stage: null, locality: null, populationMakeup: null,
          population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
          hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
          narrative: 'A growing community of practice.',
        },
      },
    }));

    const result = await updateNucleus('Alpha', { narrative: 'A growing community of practice.' });

    expect(result?.narrative).toBe('A growing community of practice.');
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables.patch).toEqual({ narrative: 'A growing community of practice.' });
  });

  test('sends the nucleusType field', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        updateNucleus: {
          stage: null, locality: null, populationMakeup: null,
          population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
          hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
          narrative: null, nucleusType: 'Network',
        },
      },
    }));

    const result = await updateNucleus('Alpha', { nucleusType: 'Network' });

    expect(result?.nucleusType).toBe('Network');
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables.patch).toEqual({ nucleusType: 'Network' });
  });

  test('sends the parentNucleusName field, including explicit null to clear it', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: {
        updateNucleus: {
          stage: null, locality: null, populationMakeup: null,
          population: null, households: null, connectedPopulation: null, connectedHouseholds: null,
          hasSocialAction: null, socialActionDescription: null, hasCommunityGatherings: null, communityGatheringDescription: null,
          narrative: null, nucleusType: null, parentName: null,
        },
      },
    }));

    await updateNucleus('Alpha', { parentNucleusName: null });

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables.patch).toEqual({ parentNucleusName: null });
  });
});

describe('getActivitySummaries', () => {
  test('sends a query for the nucleus and returns all four activity rollups', async () => {
    const summary = { number: 4, participants: 30, participantsFof: 10, isOverridden: false };
    mockFetch.mockResolvedValue(jsonResponse({
      data: { nucleus: { devotionalGathering: summary, childrensClasses: summary, juniorYouthGroups: summary, studyCircles: summary } },
    }));

    const result = await getActivitySummaries('Alpha');

    const shown = { ...summary, offSrp: false };
    expect(result).toEqual({ devotionalGathering: shown, childrensClasses: shown, juniorYouthGroups: shown, studyCircles: shown });
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('http://localhost:8000');
    const body = JSON.parse(init.body as string);
    expect(body.variables).toEqual({ name: 'Alpha' });
    expect(body.query).toContain('devotionalGathering');
    expect(body.query).toContain('childrensClasses');
    expect(body.query).toContain('juniorYouthGroups');
    expect(body.query).toContain('studyCircles');
    expect(body.query).toContain('isOverridden');
  });

  test('returns null when the nucleus is not found', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));

    const result = await getActivitySummaries('Nonexistent');

    expect(result).toBeNull();
  });

  test('throws when the HTTP response is not ok', async () => {
    mockFetch.mockResolvedValue(jsonResponse({}, false, 500));

    await expect(getActivitySummaries('Alpha')).rejects.toThrow('cluster-notebook request failed: 500');
  });

  test('throws when the response contains GraphQL errors', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ errors: [{ message: 'nucleus name is required' }] }));

    await expect(getActivitySummaries('Alpha')).rejects.toThrow('nucleus name is required');
  });
});

describe('updateActivitySummary', () => {
  test('sends the mutation with the activity type and fields, and returns all four rollups', async () => {
    const updated = { number: 5, participants: 40, participantsFof: 12, isOverridden: true };
    mockFetch.mockResolvedValue(jsonResponse({
      data: { updateActivitySummary: { devotionalGathering: updated, childrensClasses: null, juniorYouthGroups: null, studyCircles: null } },
    }));

    const result = await updateActivitySummary('Alpha', 'DEVOTIONAL_GATHERING', { number: 5, participants: 40, participantsFof: 12 });

    expect(result?.devotionalGathering).toEqual({ ...updated, offSrp: false });
    const [, init] = mockFetch.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(body.variables).toEqual({ nucleusName: 'Alpha', activityType: 'DEVOTIONAL_GATHERING', number: 5, participants: 40, participantsFof: 12 });
    expect(body.query).toContain('updateActivitySummary');
  });

  test('sends the singular ActivityType enum value for each activity type', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: { updateActivitySummary: { devotionalGathering: null, childrensClasses: null, juniorYouthGroups: null, studyCircles: null } },
    }));

    await updateActivitySummary('Alpha', 'CHILDRENS_CLASS', { number: 2 });
    await updateActivitySummary('Alpha', 'JUNIOR_YOUTH_GROUP', { number: 3 });
    await updateActivitySummary('Alpha', 'STUDY_CIRCLE', { number: 1 });

    const activityTypes = mockFetch.mock.calls.map(call => JSON.parse(call[1].body as string).variables.activityType);
    expect(activityTypes).toEqual(['CHILDRENS_CLASS', 'JUNIOR_YOUTH_GROUP', 'STUDY_CIRCLE']);
  });

  test('omits fields not provided from the GraphQL variables entirely, rather than defaulting them to a clearing null', async () => {
    // cluster-notebook's resolver defaults number/participants/participantsFof to
    // strawberry.UNSET and only assigns a field when it's not UNSET -- a variable
    // genuinely absent from the request resolves to UNSET (left alone), while an
    // explicit `null` is a real clear. Confirmed with cluster-notebook directly,
    // 2026-10-03, after their audit log caught the previous `?? null` default
    // silently wiping fields this function was never told to touch.
    mockFetch.mockResolvedValue(jsonResponse({
      data: { updateActivitySummary: { devotionalGathering: null, childrensClasses: null, juniorYouthGroups: null, studyCircles: null } },
    }));

    await updateActivitySummary('Alpha', 'DEVOTIONAL_GATHERING', { number: 5 });

    const [, init] = mockFetch.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(body.variables).toEqual({ nucleusName: 'Alpha', activityType: 'DEVOTIONAL_GATHERING', number: 5 });
  });

  test('sends an explicit null for a field the caller deliberately set to null', async () => {
    mockFetch.mockResolvedValue(jsonResponse({
      data: { updateActivitySummary: { devotionalGathering: null, childrensClasses: null, juniorYouthGroups: null, studyCircles: null } },
    }));

    await updateActivitySummary('Alpha', 'DEVOTIONAL_GATHERING', { number: 5, participants: null });

    const [, init] = mockFetch.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(body.variables).toEqual({ nucleusName: 'Alpha', activityType: 'DEVOTIONAL_GATHERING', number: 5, participants: null });
  });

  test('throws when the mutation returns null (no matching nucleus)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { updateActivitySummary: null } }));

    await expect(updateActivitySummary('Nonexistent', 'DEVOTIONAL_GATHERING', { number: 5 })).rejects.toThrow('cluster-notebook has no nucleus named "Nonexistent"');
  });
});

describe('getNucleusCounts', () => {
  const namedCounts = { inConversation: 37, inEducationalActivities: 15, educationalFacilitators: 6, devotionalHosts: 5, protagonists: 0, helpingOthers: 0, accompanying: 1, nucleiCounted: 4 };
  test('asks for memberCount and every named count, and returns them', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { memberCount: 5, namedCounts } } }));
    expect(await getNucleusCounts('Alpha')).toEqual({ memberCount: 5, namedCounts });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Alpha' });
    const query = (body.query as string).replace(/\s+/g, ' ');
    expect(query).toContain(
      'nucleus(name: $name) { memberCount namedCounts { inConversation inEducationalActivities educationalFacilitators devotionalHosts protagonists helpingOthers accompanying nucleiCounted }');
    expect(query).not.toContain('activityTotals');
  });
  test('null when the nucleus is not found', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    expect(await getNucleusCounts('Nonexistent')).toBeNull();
  });
});

describe('SRP actions and coded errors', () => {
  test('request maps extensions.code to ClusterNotebookCodedError', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ errors: [{ message: 'x', extensions: { code: 'SRP_NAME_CLASH' } }] }));
    const err = await createNucleus('Alpha', 'NC-1 Test', 'Elm Locality').catch(e => e);
    expect(err).toBeInstanceOf(ClusterNotebookCodedError);
    expect(err.code).toBe('SRP_NAME_CLASH');
    expect(err.upstreamMessage).toBe('x');
    expect(err).not.toBeInstanceOf(ClusterNotebookForbiddenError);
  });

  test('a coded error carries the full extensions (MOVE_REFUSED lists people)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ errors: [{ message: 'x', extensions: { code: 'MOVE_REFUSED', people: [{ id: 'p1', code: 'FORBIDDEN' }, { id: 'p2', code: 'OTHER_CLUSTER' }] } }] }));
    const err = await createNucleus('Alpha', 'NC-1 Test').catch(e => e);
    expect(err.extensions).toEqual({ code: 'MOVE_REFUSED', people: [{ id: 'p1', code: 'FORBIDDEN' }, { id: 'p2', code: 'OTHER_CLUSTER' }] });
  });

  test('FORBIDDEN still throws ClusterNotebookForbiddenError', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ errors: [{ message: 'x', extensions: { code: 'FORBIDDEN' } }] }));
    await expect(createNucleus('Alpha', 'NC-1 Test')).rejects.toBeInstanceOf(ClusterNotebookForbiddenError);
  });

  test('createNucleus sends srpLocalityName only when given', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { createNucleus: null } }));
    await createNucleus('Alpha', 'NC-1 Test', 'Elm Locality');
    expect(JSON.parse(mockFetch.mock.calls[0][1].body).variables)
      .toEqual({ name: 'Alpha', clusterName: 'NC-1 Test', srpLocalityName: 'Elm Locality' });
    await createNucleus('Alpha', 'NC-1 Test');
    expect(JSON.parse(mockFetch.mock.calls[1][1].body).variables)
      .toEqual({ name: 'Alpha', clusterName: 'NC-1 Test' });
  });

  test('pushNucleusToSrp posts the mutation with the name', async () => {
    const fields = { stage: 'Initial/2' };
    mockFetch.mockResolvedValue(jsonResponse({ data: { pushNucleusToSrp: fields } }));
    const result = await pushNucleusToSrp('Alpha');
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.query).toContain('pushNucleusToSrp(name: $name)');
    expect(body.variables).toEqual({ name: 'Alpha' });
    expect(result).toEqual(fields);
  });

  test('getAllNuclei requests inSrp and srpAction', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nuclei: [] } }));
    await getAllNuclei();
    const { query } = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(query).toContain('inSrp');
    expect(query).toContain('srpAction { action status');
    expect(query).toContain('srpChanged');
    expect(query).toContain('location { type id localityId }');
  });
});

describe('getNucleusBoundaries', () => {
  test('asks for the boundaries of one nucleus and returns them as given', async () => {
    const boundaries = [{ kind: 'drawn', source: 'test', name: 'Alpha', key: null, geometry: { type: 'Polygon', coordinates: [] }, validFrom: '2026-12-01T00:00:00Z' }];
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { boundaries } } }));
    expect(await getNucleusBoundaries('Alpha')).toEqual(boundaries);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Alpha' });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('boundaries { kind source name key geometry validFrom }');
  });

  test('is null for a nucleus the caller cannot read', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    expect(await getNucleusBoundaries('Gone')).toBeNull();
  });
});

// Q201 (confirmed with cluster-notebook 2026-12-13, their #469): a nucleus's createableEntityTypes has "individual" where
// the user may add a person into it: cluster-level creators everywhere, a role holder on the role's nucleus and those under it.
describe('getPersonNuclei', () => {
  test('each nucleus with its type, cluster and what the user may create in it', async () => {
    const rows = [{ name: 'Alpha', nucleusType: 'Neighborhood', cluster: { name: 'Test Cluster' }, myPermissions: { createableEntityTypes: ['individual'] } }];
    mockFetch.mockResolvedValue(jsonResponse({ data: { nuclei: rows } }));
    expect(await getPersonNuclei()).toEqual(rows);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query.replace(/\s+/g, ' ')).toContain('nuclei { name nucleusType cluster { name } myPermissions { createableEntityTypes } }');
  });
});
