import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { individualDisplayName } from '@kalantar-bahai/activity-ui';
import { circleCreatePlaces, checkFromCn, checkSrpActivities, getSrpActivities, suggestNucleusForAddress, newPersonTemplate, createPerson, getPersonNotes, addPersonNote, deletePersonNote, findPeople, getMoveContext, getNucleusId, updatePersonDetails, getNucleusPeople, getNucleusWorkers, getPersonDetails, hideIndividual, moveIndividuals, searchIndividuals, unhideIndividual, updateNucleusWorkers } from './people';
import type { MoveContext, MoveResult, NucleusPerson, PersonDetails } from './people';
import type { Individual, PersonSummary } from './types';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

describe('individualDisplayName', () => {
  test('joins first/middle/family names', () => {
    const ind: Individual = { id: '1', firstName: 'Jane', middleNames: 'Q', familyName: 'Doe', nickname: null, sex: null, phone: null, email: null, ageCategory: null, inSrp: true };
    expect(individualDisplayName(ind)).toBe('Jane Q Doe');
  });

  test('appends nickname in parentheses when present', () => {
    const ind: Individual = { id: '1', firstName: 'Jane', middleNames: null, familyName: 'Doe', nickname: 'JJ', sex: null, phone: null, email: null, ageCategory: null, inSrp: true };
    expect(individualDisplayName(ind)).toBe('Jane Doe (JJ)');
  });

  test('falls back to (unnamed) when no name parts exist', () => {
    const ind: Individual = { id: '1', firstName: null, middleNames: null, familyName: null, nickname: null, sex: null, phone: null, email: null, ageCategory: null, inSrp: true };
    expect(individualDisplayName(ind)).toBe('(unnamed)');
  });
});

describe('searchIndividuals', () => {
  test('sends the nucleusName and search term, scoped to that nucleus\'s cluster', async () => {
    const alice: PersonSummary = { id: '1', firstName: 'Alice', familyName: 'Smith', middleNames: null, nickname: null, place: null, placeSync: null, inSrp: true };
    mockFetch.mockResolvedValue(jsonResponse({ data: { individuals: [alice] } }));

    const result = await searchIndividuals('Alpha', 'Ali');

    expect(result).toEqual([alice]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ nucleusName: 'Alpha', search: 'Ali', limit: null });
  });

  // cluster-notebook #639 (issue #593): forCircle asks for age group on a place search, for the activity screens.
  test('a place search for a circle sends forCircle: true; without it, nothing extra', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { individuals: [] } }));
    await searchIndividuals({ place: 'l1' }, 'Ali', 5, { forCircle: true });
    const circle = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(circle.variables).toEqual({ placeId: 'l1', search: 'Ali', limit: 5, forCircle: true });
    expect(circle.query).toContain('$forCircle: Boolean');
    expect(circle.query).toContain('forCircle: $forCircle');

    await searchIndividuals({ place: 'l1' }, 'Ali');
    const gathering = JSON.parse(mockFetch.mock.calls[1][1].body as string);
    expect(gathering.variables).toEqual({ placeId: 'l1', search: 'Ali', limit: null });
    expect(gathering.query).not.toContain('forCircle');
  });
  test('a nucleus search never sends forCircle', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { individuals: [] } }));
    await searchIndividuals('Alpha', 'Ali', 5, { forCircle: true });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).not.toContain('forCircle');
    expect(body.variables).toEqual({ nucleusName: 'Alpha', search: 'Ali', limit: 5 });
  });

  // Confirmed with cluster-notebook 2026-11-18: individuals() returns PersonSummary (no sex, phone or email); since
  // 2026-12-01 (their #163) also ageCategory and address, for the pickers.
  test('asks for the name, place, age category and address fields', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { individuals: [] } }));

    await searchIndividuals('Alpha');

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    // Drop the household sub-selection first (it nests), then the one-level place selections.
    const selection = (body.query as string).match(/individuals\([^)]*\)\s*\{([\s\S]*)\}\s*\}/)![1]
      .replace(/(?:household|birthdatePerson) \{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '').replace(/\{[^}]*\}/g, '').trim().split(/\s+/).sort();
    // ageCategory and address (#201; cluster-notebook #163): address is null unless the caller may edit that person.
    expect(selection).toEqual(['address', 'ageCategory', 'familyName', 'firstName', 'id', 'inSrp', 'middleNames', 'nickname', 'place', 'placeSync']);
    expect(body.query).toMatch(/household \{ id size address srpState srpProblem srpWaitingReason srpWaitingPerson \{ individualId name birthYear \} srpWaitingMatch \{ individualId name birthYear \} contact \{[^}]*\} members \{[^}]*\} \}/);
    expect(body.query).toContain('place { id name type locality cluster localityId homeNucleus }');
    expect(body.query).toContain('placeSync { status code birthdatePerson { id firstName familyName middleNames nickname } }');
  });

  test('sends null search when omitted', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { individuals: [] } }));

    await searchIndividuals('Alpha');

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ nucleusName: 'Alpha', search: null, limit: null });
  });

  test('sends the limit when given', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { individuals: [] } }));

    await searchIndividuals('Alpha', 'Ali', 21);

    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ nucleusName: 'Alpha', search: 'Ali', limit: 21 });
  });
});

describe('getNucleusPeople', () => {
  test('asks for what was recognised in each address (stage 4a)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { people: [] } } }));
    await getNucleusPeople('Maple Court');
    const q = (JSON.parse(mockFetch.mock.calls[0][1].body as string).query as string).replace(/\s+/g, ' ');
    expect(q).toContain('address addressParts { number street streetKey building buildingKey unit }');
  });
  test('returns the people connected to the nucleus', async () => {
    const person: NucleusPerson = {
      individual: { id: '7', firstName: 'Ana', familyName: 'Lopez', middleNames: null, nickname: null, place: { id: 'S1', name: 'Hazelside', type: 'SETTING', locality: 'Nucleus A', cluster: 'Locality B', localityId: 'L1', homeNucleus: 'Alpha' }, placeSync: { status: 'pending', code: null }, inSrp: false },
      address: null, roles: ['promoter'], isResident: true, ageCategory: null, devotionalHost: null,
      participates: true, inSpaces: false, facilitates: false, hidden: false, hide: null,
      participation: [{ activityId: 'A1', activityType: 'sc', heldAt: 'Hazelside', role: 'PARTICIPANT', studyItem: 'Book 1', studyItemTitle: 'Reflections on the Life of the Spirit', startDate: '2026-01-05', endDate: null, completed: false, current: true, studyItemShortName: 'B1', personCompleted: null, localityName: 'Hazelside', rostersReadAt: null }],
    };
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { people: [person] } } }));

    const result = await getNucleusPeople('Alpha');

    expect(result).toEqual([person]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Alpha' });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('people(includeHidden: true) { individual { id firstName familyName middleNames nickname inSrp place { id name type locality cluster localityId homeNucleus } placeSync { status code birthdatePerson { id firstName familyName middleNames nickname } } household { id size address srpState srpProblem srpWaitingReason srpWaitingPerson { individualId name birthYear } srpWaitingMatch { individualId name birthYear } contact { id firstName familyName middleNames nickname inSrp } members { id firstName familyName middleNames nickname inSrp } } } address addressParts { number street streetKey building buildingKey unit } cautionWarning leavingHousehold { individual { id firstName familyName middleNames nickname } status code householdContact { id firstName familyName middleNames nickname } } roles isResident ageCategory devotionalHost participates inSpaces facilitates participation { activityId activityType heldAt role studyItem studyItemTitle startDate endDate completed current studyItemShortName personCompleted localityName rostersReadAt activityStartDate startDatePrecision endDatePrecision activityStartDatePrecision activityOpen joinedOn joinedHow leftOn leftHow suspended } hidden hide { hiddenAt reason hiddenBy { id firstName familyName middleNames nickname inSrp place { id name type locality cluster localityId homeNucleus } placeSync { status code birthdatePerson { id firstName familyName middleNames nickname } } } } }');
  });

  test('returns null when the nucleus is not found', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));

    expect(await getNucleusPeople('Nonexistent')).toBeNull();
  });
});

describe('getPersonDetails', () => {
  const details: PersonDetails = {
    individual: { id: '7', firstName: 'Ana', familyName: 'Lopez', middleNames: null, nickname: null, place: null, placeSync: null, inSrp: true },
    estimatedAge: 34, isRegistered: true, registrationDate: '2020-01-02', address: '1 Test St',
    phones: ['555-0100'], emails: ['ana@example.test'], srpComments: null,
    checks: { backgroundCheckExpiration: '2027-01-01', motorVehicleClearance: true },
    firstName: 'Ana', familyName: 'Lopez', sex: 'FEMALE', birthdate: '1992-01-01', birthdateIsEstimated: true, devotionalHost: null,
    canEdit: true, srp: null, fieldSync: [{ field: 'ADDRESS', status: 'ON_ITS_WAY', code: null, requestedAt: '2026-11-29T10:00:00Z' }],
    items: [],
    contacts: [], canEditContacts: true,
  };

  test('sends both variables, selects checks, returns the object as given', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { personDetails: details } }));

    expect(await getPersonDetails('7', 'Alpha')).toEqual(details);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7', nucleusName: 'Alpha' });
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('query GetPersonDetails($individualId: String!, $nucleusName: String!)');
    expect(q).toContain('personDetails(individualId: $individualId, nucleusName: $nucleusName)');
    expect(q).toContain('checks { backgroundCheckExpiration motorVehicleClearance }');
    expect(q).toContain('firstName familyName sex birthdate birthdateIsEstimated address phones emails devotionalHost canEdit');
    expect(q).toContain('srp { firstName familyName sex birthdate birthdateIsEstimated address phones emails devotionalHost }');
    expect(q).toContain('fieldSync { field definitionId status code requestedAt }');
    expect(q).toContain('comment { segments { text definitionId } }');
    expect(q).toContain('homeNucleus { id name }');
    expect(q).toContain('addressParts { number street streetKey building buildingKey unit } location { lat lng accuracy recordedAt }');
    expect(q).toContain('items { definitionId name kind value values options { key label } canEdit entries { year program name session ageCategory } display }');
    expect(q).toContain('contacts { id relationship name phone email } canEditContacts');
    expect(q).toContain('caution { warning reason setAt canEdit } canEditCaution');
    expect(q).toContain('archivedAt archivedIn canArchive');
    // Q191 part B (cluster-notebook #431).
    expect(q).toContain('canMove hideAt { id name } unhideAt { id name } deleteRefusal');
    expect(q).toContain('participation { activityId activityType heldAt role studyItem studyItemTitle startDate endDate completed current studyItemShortName personCompleted localityName rostersReadAt activityStartDate startDatePrecision endDatePrecision activityStartDatePrecision activityOpen joinedOn joinedHow leftOn leftHow suspended }');
    expect(q).toContain('archive { id individualId action status code message');
    expect(q).toContain('archiveEffects { household roles login openActivities }');
    expect(q).toContain('ageCategory household { id contact { id } members { id firstName familyName middleNames nickname } } } estimatedAge');
  });

  test('with no nucleus, sends a query that has no nucleusName at all', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { personDetails: details } }));

    expect(await getPersonDetails('7', null)).toEqual(details);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7' });
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('personDetails(individualId: $individualId)');
    expect(q).not.toContain('nucleusName');
  });

  test('returns null when personDetails is null', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { personDetails: null } }));

    expect(await getPersonDetails('7', 'Alpha')).toBeNull();
  });
});

describe('updatePersonDetails', () => {
  // Q191 part C (cluster-notebook #433): one save of the details and a move, all or nothing.
  test('with moveTo: the details and the move in one mutation', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { updatePersonDetails: { canEdit: true } } }));
    await updatePersonDetails('7', null, { address: '22 Sample Court' }, 'loc9');
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7', patch: { address: '22 Sample Court' }, moveTo: 'loc9' });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('updatePersonDetails(individualId: $individualId, patch: $patch, moveTo: $moveTo)');
  });
  test('with no nucleus, sends a mutation that has no nucleusId at all (#220)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { updatePersonDetails: { canEdit: true } } }));
    await updatePersonDetails('7', null, { firstName: 'Ada' });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7', patch: { firstName: 'Ada' } });
    expect(body.query).not.toContain('nucleusId');
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('updatePersonDetails(individualId: $individualId, patch: $patch)');
  });
  test('sends the person, the nucleus id and the patch as given, and returns the details', async () => {
    const saved = { canEdit: true, firstName: 'Ada' };
    mockFetch.mockResolvedValue(jsonResponse({ data: { updatePersonDetails: saved } }));

    expect(await updatePersonDetails('7', 'n1', { firstName: 'Ada', familyName: null, phones: [] })).toEqual(saved);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7', nucleusId: 'n1', patch: { firstName: 'Ada', familyName: null, phones: [] } });
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('updatePersonDetails(individualId: $individualId, nucleusId: $nucleusId, patch: $patch)');
    expect(q).toContain('fieldSync { field definitionId status code requestedAt }');
    expect(q).toContain('comment { segments { text definitionId } }');
    expect(q).toContain('items { definitionId name kind value values options { key label } canEdit entries { year program name session ageCategory } display }');
    expect(q).toContain('contacts { id relationship name phone email } canEditContacts');
  });
});

describe('getNucleusId', () => {
  test("returns the nucleus's id, or null when not found", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { nucleus: { id: 'n1' } } }));
    expect(await getNucleusId('Maple Court')).toBe('n1');
    mockFetch.mockResolvedValueOnce(jsonResponse({ data: { nucleus: null } }));
    expect(await getNucleusId('Nowhere')).toBeNull();
  });
});

describe('moveIndividuals', () => {
  test('sends the ids, destination id and household flag, returns per-person results', async () => {
    const results: MoveResult[] = [{ individual: null, moved: false, code: 'FORBIDDEN' }];
    mockFetch.mockResolvedValue(jsonResponse({ data: { moveIndividuals: results } }));

    expect(await moveIndividuals(['a'], 'L1', true)).toEqual(results);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualIds: ['a'], locationId: 'L1', withHousehold: true });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('moved code');
  });
});

describe('getMoveContext', () => {
  test('reads the nucleus place and where moving out goes', async () => {
    const ctx: MoveContext = {
      location: { id: 'S1', name: 'Hazelside', type: 'SETTING', locality: 'Nucleus A', cluster: 'Locality B', localityId: 'L1', homeNucleus: 'Alpha' },
      moveOutPlace: { id: 'L1', name: 'Nucleus A', type: 'LOCALITY', locality: null, cluster: 'Locality B', localityId: null, homeNucleus: null },
      isHome: true, inSrp: false, srpPlace: null,
    };
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { location: ctx.location, moveOutPlace: ctx.moveOutPlace, isHome: true, inSrp: false, srpPlace: null } } }));

    expect(await getMoveContext('Alpha')).toEqual(ctx);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Alpha' });
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('location { id name type locality cluster localityId homeNucleus }');
    expect(q).toContain('moveOutPlace { id name type locality cluster localityId homeNucleus }');
    expect(q).not.toContain('parentNucleus');
    expect(q).toContain('isHome inSrp srpPlace { id name type locality cluster localityId homeNucleus }');
  });

  test('returns null when the nucleus is not found', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    expect(await getMoveContext('Nonexistent')).toBeNull();
  });
});

describe('getNucleusWorkers', () => {
  test('returns the workers for the given role', async () => {
    const bob: Individual = { id: '2', firstName: 'Bob', familyName: null, middleNames: null, nickname: null, sex: null, phone: null, email: null, ageCategory: null, inSrp: true };
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { workers: [bob] } } }));

    const result = await getNucleusWorkers('Alpha', 'accompanier');

    expect(result).toEqual([bob]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Alpha', role: 'accompanier', includeHidden: false });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('workers(role: $role, includeHidden: $includeHidden)');
  });

  test('sends includeHidden: true when asked', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { workers: [] } } }));
    await getNucleusWorkers('A', 'promoter', true);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'A', role: 'promoter', includeHidden: true });
  });

  test('returns an empty array when the nucleus is not found', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));

    const result = await getNucleusWorkers('Nonexistent', 'accompanier');

    expect(result).toEqual([]);
  });
});

describe('updateNucleusWorkers', () => {
  test('sends the full ordered personIds list and returns the updated workers', async () => {
    const bob: Individual = { id: '2', firstName: 'Bob', familyName: null, middleNames: null, nickname: null, sex: null, phone: null, email: null, ageCategory: null, inSrp: true };
    mockFetch.mockResolvedValue(jsonResponse({ data: { updateNucleusWorkers: { workers: [bob] } } }));

    const result = await updateNucleusWorkers('Alpha', 'accompanier', ['2']);

    expect(result).toEqual([bob]);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Alpha', role: 'accompanier', personIds: ['2'], includesHidden: false });
  });

  test('sends includesHidden: true when the list includes hidden people', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { updateNucleusWorkers: { workers: [] } } }));
    await updateNucleusWorkers('Alpha', 'promoter', ['2'], true);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Alpha', role: 'promoter', personIds: ['2'], includesHidden: true });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('personIds: $personIds, includesHidden: $includesHidden');
  });

  test('throws when the mutation returns null (no matching nucleus)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { updateNucleusWorkers: null } }));

    await expect(updateNucleusWorkers('Nonexistent', 'accompanier', [])).rejects.toThrow('cluster-notebook has no nucleus named "Nonexistent"');
  });
});

describe('hideIndividual / unhideIndividual', () => {
  const person = {
    individual: { id: '7', firstName: 'Ana', familyName: 'Lopez', middleNames: null, nickname: null, place: null, placeSync: null, inSrp: false },
    address: null,
    roles: [], isResident: true, ageCategory: null, devotionalHost: null, participates: false, inSpaces: false, facilitates: false,
    participation: [], hidden: true, hide: { hiddenAt: '2026-11-23T10:00:00Z', reason: 'Moved away', hiddenBy: null },
  } as NucleusPerson;

  test('hide sends individualId, nucleusName and reason, and returns the person', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { hideIndividual: person } }));
    const result = await hideIndividual('7', 'Alpha', 'Moved away');
    expect(result).toEqual(person);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7', nucleusName: 'Alpha', reason: 'Moved away' });
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('hideIndividual(individualId: $individualId, nucleusName: $nucleusName, reason: $reason)');
    expect(q).toContain('hidden hide { hiddenAt reason hiddenBy {');
  });

  test('hide with no reason sends null; null result for an unknown nucleus', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { hideIndividual: null } }));
    expect(await hideIndividual('7', 'Nowhere', null)).toBeNull();
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7', nucleusName: 'Nowhere', reason: null });
  });

  test('unhide sends individualId and nucleusName, and returns the person or null', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { unhideIndividual: person } }));
    expect(await unhideIndividual('7', 'Alpha')).toEqual(person);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7', nucleusName: 'Alpha' });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('unhideIndividual(individualId: $individualId, nucleusName: $nucleusName)');

    mockFetch.mockResolvedValue(jsonResponse({ data: { unhideIndividual: null } }));
    expect(await unhideIndividual('7', 'Nowhere')).toBeNull();
  });
});

describe('findPeople (#220)', () => {
  test('sends the text and limit and returns the matches as given', async () => {
    const answer = { people: [{ individual: { id: 'p1' }, homeNucleus: null }], more: false };
    mockFetch.mockResolvedValue(jsonResponse({ data: { findPeople: answer } }));
    expect(await findPeople('ada ex', 5)).toEqual(answer);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ search: 'ada ex', limit: 5 });
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('findPeople(search: $search, limit: $limit) { people { individual {');
    expect(q).toContain('household { size } archivedAt } homeNucleus { id name } } more }');
  });

  test('includeArchived is sent only when asked for (Q174, cluster-notebook #396)', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { findPeople: { people: [], more: false } } }));
    await findPeople('ada', 5, true);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ search: 'ada', limit: 5, includeArchived: true });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('findPeople(search: $search, limit: $limit, includeArchived: $includeArchived)');
    await findPeople('ada', 5);
    const plain = JSON.parse(mockFetch.mock.calls[1][1].body as string);
    expect(plain.variables).toEqual({ search: 'ada', limit: 5 });
    expect(plain.query).not.toContain('includeArchived');
  });
});

describe('checkSrpActivities (#323)', () => {
  test("asks for a check of the person's SRP activities and returns its state", async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { checkSrpActivities: { status: 'PENDING', entries: [] } } }));
    expect(await checkSrpActivities('i1')).toEqual({ status: 'PENDING', entries: [] });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.variables).toEqual({ individualId: 'i1' });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('checkSrpActivities(individualId: $individualId) { status requestedAt startedAt checkedAt error errorDetail retryAfter waitingFor unreadableRecords { count records { section listName reason studyItem } } entries { activityId type locality notReadHere notOnOurRoster rostersReadAt items { title role completed startDate completedDate completedDatePrecision } } books { activityType studyItem title role completed completedDate completedDatePrecision linked } }');
  });
});

describe('getSrpActivities (#368)', () => {
  test('reads the latest check with a query, never the mutation', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { personSrpActivities: { status: 'FAILED', entries: [] } } }));
    expect(await getSrpActivities('i1')).toEqual({ status: 'FAILED', entries: [] });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.query).toMatch(/^\s*query /);
    expect(body.query).toContain('personSrpActivities(individualId: $individualId)');
    expect(body.query).not.toContain('checkSrpActivities');
  });
});

describe('suggestNucleusForAddress (Q191 part C, cluster-notebook #433)', () => {
  test('asks for the person and the address typed, and returns the suggestion with where it came from', async () => {
    const hit = { nucleus: { id: 'n2', name: 'Cedar Hollow' }, source: 'STREET', building: null, street: 'Sample Court' };
    mockFetch.mockResolvedValue(jsonResponse({ data: { suggestNucleusForAddress: hit } }));
    expect(await suggestNucleusForAddress({ individualId: '7' }, '22 Sample Court')).toEqual(hit);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7', address: '22 Sample Court' });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('suggestNucleusForAddress(individualId: $individualId, address: $address) { nucleus { id name } source building street }');
  });
});

// Add person (coordinator 2026-12-12; confirmed with cluster-notebook the same day).
describe('Add person', () => {
  test('newPersonTemplate: a blank PersonDetails for the cluster, read like any person', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { newPersonTemplate: { canEdit: true } } }));
    expect(await newPersonTemplate('Test Cluster')).toEqual({ canEdit: true });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ cluster: 'Test Cluster' });
    const q = (body.query as string).replace(/\s+/g, ' ');
    expect(q).toContain('newPersonTemplate(cluster: $cluster) {');
    expect(q).toContain('canMove hideAt { id name }');
  });
  test('createPerson: the cluster, the patch and a place in one mutation; moveTo left out when none', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { createPerson: { canEdit: true } } }));
    await createPerson('Test Cluster', { firstName: 'Ana' }, 'loc2');
    let body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ cluster: 'Test Cluster', patch: { firstName: 'Ana' }, moveTo: 'loc2' });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('createPerson(cluster: $cluster, patch: $patch, moveTo: $moveTo) {');
    await createPerson('Test Cluster', { firstName: 'Ana' }, null);
    body = JSON.parse(mockFetch.mock.calls[1][1].body as string);
    expect(body.variables).toEqual({ cluster: 'Test Cluster', patch: { firstName: 'Ana' } });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('createPerson(cluster: $cluster, patch: $patch) {');
  });
  test('suggestNucleusForAddress for someone not made yet asks by cluster', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { suggestNucleusForAddress: null } }));
    await suggestNucleusForAddress({ cluster: 'Test Cluster' }, '22 Sample Court');
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ cluster: 'Test Cluster', address: '22 Sample Court' });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('suggestNucleusForAddress(cluster: $cluster, address: $address)');
  });
});

// Notes on people (Q194; confirmed with cluster-notebook 2026-12-12).
describe('person notes', () => {
  test('PersonDetails carries the count and whether a note may be added', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { personDetails: { canEdit: true } } }));
    await getPersonDetails('7', null);
    const q = (JSON.parse(mockFetch.mock.calls[0][1].body as string).query as string).replace(/\s+/g, ' ');
    expect(q).toContain('noteCount canAddNote addsAsTutor');
  });
  test('getPersonNotes: newest first, ten at a time, older than the last shown', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { personNotes: { notes: [], more: false } } }));
    expect(await getPersonNotes('7', 'n1', 'note9')).toEqual({ notes: [], more: false });
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7', nucleusId: 'n1', limit: 10, before: 'note9' });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('personNotes(individualId: $individualId, nucleusId: $nucleusId, limit: $limit, before: $before) { notes { id createdAt text byApp kind canDelete hasUserText author {');
  });
  // The owner (2026-12-13): the popup's answer fills in the "Added." note (cluster-notebook's fillAddedNote).
  test('addPersonNote, filling in "Added."', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { addPersonNote: { id: 'x' } } }));
    await addPersonNote('7', 'Neighbour of Ben.', true);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ individualId: '7', text: 'Neighbour of Ben.', fillAddedNote: true });
    expect((body.query as string).replace(/\s+/g, ' ')).toContain('addPersonNote(individualId: $individualId, text: $text, fillAddedNote: $fillAddedNote)');
  });
  test('addPersonNote and deletePersonNote', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { addPersonNote: { id: 'x' } } }));
    expect(await addPersonNote('7', 'Met at the devotional.')).toEqual({ id: 'x' });
    expect(JSON.parse(mockFetch.mock.calls[0][1].body as string).variables).toEqual({ individualId: '7', text: 'Met at the devotional.' });
    mockFetch.mockResolvedValue(jsonResponse({ data: { deletePersonNote: true } }));
    await deletePersonNote('x');
    const body = JSON.parse(mockFetch.mock.calls[1][1].body as string);
    expect(body.variables).toEqual({ noteId: 'x' });
    expect(body.query).toContain('deletePersonNote(noteId: $noteId)');
  });
});

// A tutor's Add person (confirmed with cluster-notebook 2026-12-24, their #628 and #635).
describe('tutor adding someone', () => {
  const sent = () => (JSON.parse(mockFetch.mock.calls[0][1].body as string).query as string).replace(/\s+/g, ' ');
  test('newPersonTemplate and createPerson ask whether the form is a tutor\'s', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { newPersonTemplate: { canEdit: true } } }));
    await newPersonTemplate('Test Cluster');
    expect(sent()).toContain('canAddNote addsAsTutor');
  });
  test('circleCreatePlaces: the caller\'s own places, each with its cluster, no arguments', async () => {
    const places = [{ id: 's1', name: 'Maple Court', kind: 'NUCLEUS', locationId: 'l1', clusterName: 'Test Cluster' }];
    mockFetch.mockResolvedValue(jsonResponse({ data: { circleCreatePlaces: places } }));
    expect(await circleCreatePlaces()).toEqual(places);
    expect(sent()).toContain('circleCreatePlaces { id name kind locationId clusterName }');
  });
});

// #613: the check's unreadableRecords said as activity-ui's.
describe('checkFromCn', () => {
  const base = { status: 'DONE' as const, requestedAt: '', startedAt: null, checkedAt: null, error: null, entries: [], books: [] };
  test('the section in words, the label from studyItem, listName left out', () => {
    expect(checkFromCn({ ...base, unreadableRecords: { count: 1, records: [{ section: 'BOOKS_AND_COURSES', listName: 'StudyCircles', reason: 'BadDate', studyItem: 'Book 4' }] } }).unreadableRecords)
      .toEqual({ count: 1, records: [{ section: 'Books and Courses', label: 'Book 4', reason: 'BadDate' }] });
  });
  test('records null (not an Administrator or CSO) stay null; no unreadableRecords stays as it is', () => {
    expect(checkFromCn({ ...base, unreadableRecords: { count: 2, records: null } }).unreadableRecords).toEqual({ count: 2, records: null });
    expect(checkFromCn({ ...base, unreadableRecords: null }).unreadableRecords).toBeNull();
    expect(checkFromCn(base).unreadableRecords).toBeUndefined();
  });
});
