import { describe, expect, test } from 'vitest';
import type { AdminPersonSend, PersonSummary, SrpPersonSend, SrpSendBlocker, SrpSendPerson } from './clusterNotebook';
import { addedNote, canCancel, confirmSend, noFamilyName, needsSettle, readAgainIn, sendLines, sendStep, settleWords } from './srpSend';

const who = (id: string, first: string, family = 'Example'): PersonSummary => ({ id, firstName: first, familyName: family, middleNames: null, nickname: null, inSrp: false, place: null, placeSync: null } as PersonSummary);
const ana = who('a', 'Ana'), ben = who('b', 'Ben'), cy = who('c', 'Cy');
const block = (code: string, person: PersonSummary, people: PersonSummary[] = [], message = `${code} message`): SrpSendBlocker => ({ code, message, person, people });
const one = (individual: PersonSummary, status: SrpSendPerson['status'], o: Partial<SrpSendPerson> = {}): SrpSendPerson =>
  ({ individual, status, atContact: false, code: null, message: null, reason: null, lookupsLeft: true, settledBy: null, mismatchedFields: [], ...o });
const req = (status: SrpPersonSend['status'], people: SrpSendPerson[]): SrpPersonSend =>
  ({ id: 's1', status, code: null, message: null, requestedAt: '2026-12-14T10:00:00Z', requestedBy: null, finishedAt: null, people });
const p = (o: Partial<AdminPersonSend>): AdminPersonSend => ({ individual: ana, srpSendPeople: [ana], srpSendBlockers: [], srpSend: null, ...o });

// Owner 2026-12-14 (cluster-notebook #478): Add to SRP from Admin → People not in SRP.
describe('sendStep', () => {
  test('nothing in the way: ready, everyone who goes (a family together)', () => {
    expect(sendStep(p({ srpSendPeople: [ana, ben] }))).toEqual({ kind: 'ready', people: [ana, ben], before: null });
    expect(confirmSend([ana])).toBe('Push Ana Example to SRP?');
    expect(confirmSend([ana, ben, cy])).toBe('Push Ana Example, Ben Example and Cy Example to SRP?');
  });
  test('details missing: whose and which, each person once; the contact for a household place', () => {
    const s = sendStep(p({ srpSendPeople: [ana, ben], srpSendBlockers: [
      block('MISSING_SEX', ana), block('MISSING_BIRTHDATE', ana), block('MISSING_FIRST_NAME', ben),
      block('MISSING_LOCALITY', ben, [ana]), block('CONTACT_HAS_NO_ADDRESS', ben, [ana]),
    ] }));
    expect(s).toEqual({ kind: 'fix', fixes: [
      { person: ana, needs: ['sex', 'age', 'neighborhood', 'address'], words: 'female or male, birthdate or age, neighborhood, address' },
      { person: ben, needs: ['firstName'], words: 'first name' },
    ], others: [] });
  });
  test('a possible duplicate: who is already in SRP, and stop', () => {
    const inSrp = { ...who('d', 'Ana'), inSrp: true };
    expect(sendStep(p({ srpSendBlockers: [block('MISSING_SEX', ana), block('POSSIBLE_DUPLICATE', ana, [inSrp])] }))).toEqual({ kind: 'duplicate', who: ana, inSrp: [inSrp] });
  });
  test('other reasons in their own words', () => {
    expect(sendStep(p({ srpSendBlockers: [block('HOUSEHOLD_PROBLEM', ana, [], 'Their household has two contacts.')] }))).toEqual({ kind: 'blocked', reasons: ['Their household has two contacts.'] });
  });
  test('a request still open (waiting, being sent, or not known yet) shows its state', () => {
    for (const st of ['WAITING', 'SENDING', 'OUTCOME_UNKNOWN'] as const) {
      const send = req(st, [one(ana, st === 'OUTCOME_UNKNOWN' ? 'OUTCOME_UNKNOWN' : st)]);
      expect(sendStep(p({ srpSend: send, srpSendBlockers: [block('MISSING_SEX', ana)] }))).toEqual({ kind: 'state', send });
    }
  });
  test('stopped partway: ready again for whoever is still not in SRP, with what happened before', () => {
    const send = req('STOPPED', [one(ana, 'CREATED'), one(ben, 'REFUSED', { message: 'SRP said no.' })]);
    expect(sendStep(p({ srpSendPeople: [ben], srpSend: send }))).toEqual({ kind: 'ready', people: [ben], before: send });
  });
  test('in SRP: done', () => {
    const send = req('CREATED', [one(ana, 'CREATED')]);
    expect(sendStep(p({ srpSendPeople: [], srpSend: send }))).toEqual({ kind: 'done', send });
  });
});

describe('the request in words', () => {
  test('one line per person: who, and where they are', () => {
    const send = req('STOPPED', [one(ana, 'CREATED'), one(ben, 'NOT_SENT', { message: 'Ben was not sent.' }), one(cy, 'NOT_SENT')]);
    expect(sendLines(send)).toEqual([
      { text: 'Ana Example: in SRP', raw: null }, { text: 'Ben Example: not sent · Ben was not sent.', raw: null }, { text: 'Cy Example: not sent', raw: null },
    ]);
  });
  // Coordinator 2026-12-18 (cluster-notebook #497): "SRP refused this." and SRP's own words (reason); the raw text
  // (message) kept for the opened person's SRP section.
  const RAW = 'write failed for id=None: The stand-in SRP refuses this person (family name Refused). (code=FAKE_REFUSED)';
  test("refused: SRP's own words when SRP gave them", () => {
    expect(sendLines(req('STOPPED', [one(ben, 'REFUSED', { message: RAW, reason: 'The stand-in SRP refuses this person (family name Refused).' })]))).toEqual([
      { text: 'Ben Example: SRP refused this. The stand-in SRP refuses this person (family name Refused).', raw: RAW },
    ]);
  });
  test('refused without SRP\'s words (refused before sending, or no words): just that, and the raw text', () => {
    expect(sendLines(req('STOPPED', [one(ben, 'REFUSED', { message: RAW })]))).toEqual([{ text: 'Ben Example: SRP refused this.', raw: RAW }]);
    expect(sendLines(req('STOPPED', [one(ben, 'REFUSED')]))).toEqual([{ text: 'Ben Example: SRP refused this.', raw: null }]);
  });
  test('Cancel only while waiting; settle only an unknown outcome with no lookups left', () => {
    expect(canCancel(req('WAITING', []))).toBe(true);
    expect(canCancel(req('SENDING', []))).toBe(false);
    expect(needsSettle(one(ana, 'OUTCOME_UNKNOWN', { lookupsLeft: false }))).toBe(true);
    expect(needsSettle(one(ana, 'OUTCOME_UNKNOWN'))).toBe(false);
    expect(needsSettle(one(ana, 'CREATED', { lookupsLeft: false }))).toBe(false);
  });
});

// Review of #454 (coordinator 2026-12-14).
describe('settling an unknown outcome', () => {
  test('say what to do first, then ask once more', () => {
    expect(settleWords(ana)).toEqual({ hint: "SRP didn't answer clearly. Look for Ana Example in SRP.", ask: 'Not in SRP? They can then be sent again.' });
  });
  test('our own words for an unknown outcome, never the server\'s message', () => {
    const send = req('OUTCOME_UNKNOWN', [one(ana, 'OUTCOME_UNKNOWN', { message: 'SrpTimeout: read timed out' })]);
    expect(sendLines(send)).toEqual([{ text: 'Ana Example: not known yet', raw: null }]);
  });
  // Found in the Lost rerun (coordinator 2026-12-18): once settled, the server's message names an error type too.
  test('settled as not in SRP: our words only', () => {
    const send = req('STOPPED', [one(ana, 'NOT_CREATED', { message: 'SRP may or may not have added them (WriteOutcomeUnknownError).' })]);
    expect(sendLines(send)).toEqual([{ text: 'Ana Example: not in SRP', raw: null }]);
  });
});

describe('progress: read again while it is on its way', () => {
  test('waiting or being sent: every few seconds', () => {
    expect(readAgainIn(req('WAITING', [one(ana, 'WAITING')]))).toBe(3000);
    expect(readAgainIn(req('SENDING', [one(ana, 'SENDING')]))).toBe(3000);
  });
  // Found in the browser: the request had finished while one person still read "being sent", and the step stayed so.
  test('the request finished but someone is still waiting or being sent: every few seconds too', () => {
    expect(readAgainIn(req('STOPPED', [one(ana, 'SENDING')]))).toBe(3000);
    expect(readAgainIn(req('STOPPED', [one(ana, 'REFUSED'), one(ben, 'WAITING')]))).toBe(3000);
  });
  // Coordinator 2026-12-17: SRP's search may still find them, so keep reading while lookups are left.
  test('an unknown outcome with lookups left: every 30 seconds', () => {
    expect(readAgainIn(req('OUTCOME_UNKNOWN', [one(ana, 'OUTCOME_UNKNOWN')]))).toBe(30_000);
    expect(readAgainIn(req('STOPPED', [one(ana, 'CREATED'), one(ben, 'OUTCOME_UNKNOWN')]))).toBe(30_000);
  });
  test('otherwise: stop', () => {
    expect(readAgainIn(req('OUTCOME_UNKNOWN', [one(ana, 'OUTCOME_UNKNOWN', { lookupsLeft: false })]))).toBeNull();
    for (const st of ['CREATED', 'STOPPED', 'CANCELLED'] as const) expect(readAgainIn(req(st, [one(ana, 'CREATED', { lookupsLeft: false })]))).toBeNull();
    expect(readAgainIn(req('STOPPED', [one(ana, 'REFUSED')]))).toBeNull();
    expect(readAgainIn(null)).toBeNull();
  });
});

describe('the line once it worked', () => {
  test('who was added; nothing when nobody was', () => {
    expect(addedNote(req('CREATED', [one(ana, 'CREATED'), one(ben, 'CREATED')]))).toEqual({ text: 'Added Ana Example and Ben Example to SRP.', mismatches: [] });
    expect(addedNote(req('STOPPED', [one(ana, 'CREATED'), one(ben, 'REFUSED')]))!.text).toBe('Added Ana Example to SRP.');
    expect(addedNote(req('STOPPED', [one(ana, 'REFUSED')]))).toBeNull();
  });
  test('what SRP shows differently, by person, in plain words', () => {
    const n = addedNote(req('CREATED', [one(ana, 'CREATED', { mismatchedFields: ['birthdate', 'is_estimated_birthdate', 'address'] }), one(ben, 'CREATED')]));
    expect(n!.mismatches).toEqual([{ person: ana, text: 'SRP shows a different: birthdate, address' }]);
  });
  test("srp-client's field names, in the app's words (birthdate once)", () => {
    const all = ['first_names', 'family_name', 'sex', 'birthdate', 'is_estimated_birthdate', 'locality', 'focus_neighbourhood', 'address', 'telephones', 'emails', 'devotional_host'];
    expect(addedNote(req('CREATED', [one(ana, 'CREATED', { mismatchedFields: all })]))!.mismatches[0].text)
      .toBe('SRP shows a different: first name, family name, sex, birthdate, locality, neighborhood, address, phone, email, devotional host');
  });
});

// Owner 2026-12-14: a family name isn't required; the confirm says when someone going has none, so it's a choice.
describe('noFamilyName', () => {
  test('anyone going without one (blank counts)', () => {
    expect(noFamilyName([ana, ben])).toBe(false);
    expect(noFamilyName([ana, { ...ben, familyName: null }])).toBe(true);
    expect(noFamilyName([{ ...ana, familyName: '  ' }])).toBe(true);
  });
});
