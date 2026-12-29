import { describe, expect, test } from 'vitest';
import { missingConfirm, missingRow } from './srpMissing';

const now = new Date('2026-12-06T20:00:00Z');
const person = (over: object = {}) => ({
  individualId: 'i1', name: 'Ada Example', cluster: 'North', locality: 'Locality A', place: 'Example Court', nucleus: 'Eastfield',
  reason: 'NOT_FOUND_IN_CLUSTER', missingSince: '2026-12-04T18:00:00Z', lastSeenAt: '2026-12-03T18:00:00Z', readId: 'r1',
  householdSize: null, householdContact: false, roles: [], rosterEntries: 0, hasLogin: false, refusal: null, ...over,
});

describe('missingRow (#319)', () => {
  test('where they were, when SRP last had them, and nothing linked', () => {
    expect(missingRow(person(), now)).toEqual({
      id: 'i1', name: 'Ada Example', place: 'Example Court · Eastfield',
      seen: 'Last in SRP 3 days ago · first missing from a Locality A read 2 days ago',
      links: ['Nothing here links to them.'], refusal: null,
    });
  });

  test('no nucleus, and never seen before the read that missed them', () => {
    expect(missingRow(person({ nucleus: null, lastSeenAt: null }), now))
      .toEqual(expect.objectContaining({ place: 'Example Court', seen: 'First missing from a Locality A read 2 days ago' }));
  });

  test('what links to them: household, roles, activity lists, login', () => {
    expect(missingRow(person({ householdSize: 3, householdContact: true, roles: ['accompanier at Eastfield'], rosterEntries: 2, hasLogin: true }), now).links)
      .toEqual(['Household of 3 (its contact)', 'accompanier at Eastfield', 'On 2 activity lists', 'Has a login']);
    expect(missingRow(person({ householdSize: 1, rosterEntries: 1 }), now).links).toEqual(['Household of 1', 'On 1 activity list']);
  });

  test("why Delete isn't offered", () => {
    expect(missingRow(person({ refusal: 'APP_USER' }), now).refusal).toBe("Can't remove: this person uses the app or has made changes here.");
    expect(missingRow(person({ refusal: 'SOMETHING_NEW' }), now).refusal).toBe("Can't remove this person here.");
  });

  test('the Delete confirm names the person and says it cannot be undone', () => {
    expect(missingConfirm('Ada Example', 'DELETED')).toEqual([
      'Delete Ada Example? This cannot be undone.',
      'They are removed from Nucleus Assistant. Activity lists keep their name.',
    ]);
  });

  test('the Moved out confirm says what happens, and what a later read brings back', () => {
    expect(missingConfirm('Ada Example', 'MOVED_OUT')).toEqual([
      'Mark Ada Example as moved out of the cluster?',
      'They are removed from Nucleus Assistant with their roles and notes. Activity lists keep their name. If they move back into a locality we read, the next read adds them again from SRP, but roles and notes kept only here are not restored.',
    ]);
  });
});
