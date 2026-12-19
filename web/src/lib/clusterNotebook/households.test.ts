import { describe, test, expect, vi, beforeEach } from 'vitest';

vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(async () => ({ getToken: vi.fn(async () => 'test-token') })),
}));

import { addHouseholdMember, createHousehold, getNucleusHouseholds, removeHouseholdMember, retryLeftHouseholdSrp, retryHouseholdSrp, setHouseholdContact, takeSrpHousehold } from './households';
import { mockFetch, jsonResponse } from './testHelpers';

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', mockFetch);
});

describe('getNucleusHouseholds', () => {
  const member = (id: string, firstName: string) => ({ id, firstName, familyName: 'Testperson', middleNames: null, nickname: null, inSrp: true });
  test('asks for the named households with contact and members, and returns them unchanged', async () => {
    const households = [
      { id: 'H1', size: 3, address: '1 Test Lane', contact: member('1', 'Ana'), members: [member('1', 'Ana'), member('2', 'Ben')] },
      { id: 'H2', size: 1, address: null, contact: null, members: [] },
    ];
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: { namedHouseholds: households } } }));
    expect(await getNucleusHouseholds('Alpha')).toEqual(households);
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(body.variables).toEqual({ name: 'Alpha' });
    const query = (body.query as string).replace(/\s+/g, ' ');
    expect(query).toContain('nucleus(name: $name) { namedHouseholds { id size address srpState srpProblem srpWaitingReason srpWaitingPerson { individualId name birthYear } srpWaitingMatch { individualId name birthYear } contact {');
    expect(query).toContain('members {');
  });
  test('null when the nucleus is not found', async () => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { nucleus: null } }));
    expect(await getNucleusHouseholds('Nonexistent')).toBeNull();
  });
});

describe('household mutations', () => {
  const hh = { id: 'h1', size: 2, address: null, srpState: 'LOCAL_ONLY', srpProblem: null, contact: null, members: [] };
  const run = async (name: string, call: () => Promise<unknown>, result: unknown = hh) => {
    mockFetch.mockResolvedValue(jsonResponse({ data: { [name]: result } }));
    const out = await call();
    const body = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    return { out, vars: body.variables, q: (body.query as string).replace(/\s+/g, ' ') };
  };

  test('createHousehold', async () => {
    const { out, vars, q } = await run('createHousehold', () => createHousehold('c1', ['m1', 'm2']));
    expect(out).toEqual(hh);
    expect(vars).toEqual({ contactId: 'c1', memberIds: ['m1', 'm2'] });
    expect(q).toContain('createHousehold(contactId: $contactId, memberIds: $memberIds)');
    expect(q).toContain('id size address srpState srpProblem srpWaitingReason srpWaitingPerson { individualId name birthYear } srpWaitingMatch { individualId name birthYear } contact {');
  });

  test('addHouseholdMember sends fromHouseholdId when given', async () => {
    const { vars, q } = await run('addHouseholdMember', () => addHouseholdMember('h1', 'p1', 'h0'));
    expect(vars).toEqual({ householdId: 'h1', individualId: 'p1', fromHouseholdId: 'h0' });
    expect(q).toContain('addHouseholdMember(householdId: $householdId, individualId: $individualId, fromHouseholdId: $fromHouseholdId)');
    expect(q).toContain('srpState');
  });

  test('addHouseholdMember omits fromHouseholdId when undefined', async () => {
    const { vars } = await run('addHouseholdMember', () => addHouseholdMember('h1', 'p1'));
    expect(vars).toEqual({ householdId: 'h1', individualId: 'p1' });
    expect('fromHouseholdId' in (vars as object)).toBe(false);
  });

  test('removeHouseholdMember returns the household, or null when it dissolved', async () => {
    const first = await run('removeHouseholdMember', () => removeHouseholdMember('h1', 'p1'));
    expect(first.out).toEqual(hh);
    expect(first.vars).toEqual({ householdId: 'h1', individualId: 'p1' });
    expect(first.q).toContain('removeHouseholdMember(householdId: $householdId, individualId: $individualId)');
    expect(first.q).toContain('srpState');
    mockFetch.mockClear();
    const second = await run('removeHouseholdMember', () => removeHouseholdMember('h1', 'p1'), null);
    expect(second.out).toBeNull();
  });

  test('setHouseholdContact', async () => {
    const { out, vars, q } = await run('setHouseholdContact', () => setHouseholdContact('h1', 'p2'));
    expect(out).toEqual(hh);
    expect(vars).toEqual({ householdId: 'h1', individualId: 'p2' });
    expect(q).toContain('setHouseholdContact(householdId: $householdId, individualId: $individualId)');
    expect(q).toContain('srpState');
  });

  test('retryHouseholdSrp', async () => {
    const { out, vars, q } = await run('retryHouseholdSrp', () => retryHouseholdSrp('h1'));
    expect(out).toEqual(hh);
    expect(vars).toEqual({ householdId: 'h1' });
    expect(q).toContain('retryHouseholdSrp(householdId: $householdId)');
    expect(q).toContain('srpProblem');
  });

  test('takeSrpHousehold', async () => {
    const { out, vars, q } = await run('takeSrpHousehold', () => takeSrpHousehold('h1'));
    expect(out).toEqual(hh);
    expect(vars).toEqual({ householdId: 'h1' });
    expect(q).toContain('takeSrpHousehold(householdId: $householdId)');
    expect(q).toContain('srpProblem');
  });

  test('takeSrpHousehold passes null through when the family dissolved', async () => {
    const { out, vars } = await run('takeSrpHousehold', () => takeSrpHousehold('h1'), null);
    expect(out).toBeNull();
    expect(vars).toEqual({ householdId: 'h1' });
  });
});

// #489 (cluster-notebook #519).
test('retryLeftHouseholdSrp sends one person leaving again; null when nothing waits', async () => {
  mockFetch.mockResolvedValue(jsonResponse({ data: { retryLeftHouseholdSrp: null } }));
  expect(await retryLeftHouseholdSrp('p1')).toBeNull();
  const b = JSON.parse(mockFetch.mock.calls[0][1].body as string);
  expect(b.variables).toEqual({ individualId: 'p1' });
  expect(b.query.replace(/\s+/g, ' ')).toContain('retryLeftHouseholdSrp(individualId: $individualId) { individual { id firstName familyName middleNames nickname } status code householdContact {');
});
