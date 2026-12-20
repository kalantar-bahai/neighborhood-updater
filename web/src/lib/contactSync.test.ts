import { describe, expect, it } from 'vitest';
import { contactDot, contactSyncNote, contactWaiting, sendsAgain, type ContactSync } from './contactSync';

const sync = (status: ContactSync['status'], code: string | null = null): ContactSync => ({ status, code, requestedAt: '2026-12-20T10:00:00Z' });
const ours = { value: 'lsa@example.org', ours: true };
const srps = { value: 'old@example.org', ours: false };

describe('how a locality’s contact stands with SRP (#524)', () => {
  it('says nothing with nothing to report', () => {
    expect(contactSyncNote(null, ours)).toBeNull();
    expect(contactSyncNote(undefined, srps)).toBeNull();
  });
  it('uses a person’s details’ words', () => {
    expect(contactSyncNote(sync('ON_ITS_WAY'), ours)).toEqual({ tone: 'wait', text: 'On its way to SRP' });
    expect(contactSyncNote(sync('FAILED'), ours)).toEqual({ tone: 'error', text: "Couldn't be sent to SRP. Edit it again to retry." });
    expect(contactSyncNote(sync('FAILED', 'OUTCOME_UNKNOWN'), ours)).toEqual({ tone: 'error', text: 'Not sure SRP took this. Check after the next update.' });
    expect(contactSyncNote(sync('CONFLICT'), srps)).toEqual({ tone: 'error', text: 'SRP has: old@example.org. Your change was not sent.' });
    expect(contactSyncNote(sync('CONFLICT'), { value: null, ours: false })?.text).toBe('SRP has: nothing recorded. Your change was not sent.');
  });
  it('says a refused value stays here only, but not for a refused clear, which shows SRP’s again', () => {
    expect(contactSyncNote(sync('REFUSED', 'ANY'), ours)?.text).toBe('SRP refused this change. It stays here only.');
    expect(contactSyncNote(sync('REFUSED', 'ANY'), srps)?.text).toBe('SRP refused this change');
  });
  it('says plainly, not as an error or as on its way, that a value is here only', () => {
    expect(contactSyncNote(sync('NOT_SENT'), ours)).toEqual({ tone: 'plain', text: 'Here only, not sent to SRP' });
  });
  it('gives each reason in plain words, and a plain refusal for any other', () => {
    const refused = (code: string) => contactSyncNote(sync('REFUSED', code), ours)!.text;
    expect(refused('CUSTOM_FIELDS')).toBe("SRP's record of this locality has extra fields that saving could lose. It stays here only.");
    expect(refused('LATIN_NAME')).toBe("SRP's record of this locality has a Latin name that saving could lose. It stays here only.");
    expect(refused('NO_ELECTORAL_UNIT')).toBe("SRP's record of this locality has no electoral unit, so we can't save it safely. It stays here only.");
    expect(refused('COMMENTS_LAYOUT')).toBe("SRP's comment needs tidying in SRP before this can be sent. It stays here only.");
    expect(refused('NOT_IN_SRP_RECORDS')).toBe('SRP has no locality of this name, or more than one. It stays here only.');
    for (const code of ['OUTSIDE_WRITABLE_SCOPE', 'SRP_O044']) expect(refused(code)).toBe("SRP doesn't let us change this locality. It stays here only.");
    for (const code of ['SRP_E42', 'SRP_REFUSED']) expect(refused(code)).toBe('SRP refused this change. It stays here only.');
  });
  it('never says "here only" where the value may be or is in SRP', () => {
    expect(contactSyncNote(sync('FAILED', 'OUTCOME_UNKNOWN'), ours)?.text).not.toContain('here only');
    expect(contactSyncNote(sync('FAILED', 'SAVE_CHANGED_OTHER_FIELDS'), ours)).toEqual({ tone: 'error', text: 'SRP took this, but something else on the locality changed too. Someone needs to check it in SRP.' });
  });
  it('says why a value that can’t be sent is here only', () => {
    expect(contactSyncNote(sync('NOT_SENT', 'OUTSIDE_WRITABLE_SCOPE'), ours)).toEqual({ tone: 'plain', text: "Here only: SRP doesn't let us change this locality" });
  });
  it('waits only while something is on its way', () => {
    expect(contactWaiting({ contactEmailSync: sync('ON_ITS_WAY'), contactPhoneSync: null })).toBe(true);
    expect(contactWaiting({ contactEmailSync: null, contactPhoneSync: sync('ON_ITS_WAY') })).toBe(true);
    expect(contactWaiting({ contactEmailSync: sync('NOT_SENT'), contactPhoneSync: sync('REFUSED') })).toBe(false);
    expect(contactWaiting({})).toBe(false);
  });
  it('sends an unchanged value again only where it is ours and did not get there', () => {
    for (const s of ['NOT_SENT', 'REFUSED', 'FAILED'] as const) expect(sendsAgain(sync(s), true)).toBe(true);
    expect(sendsAgain(sync('NOT_SENT'), false)).toBe(false);
    for (const s of ['ON_ITS_WAY', 'CONFLICT'] as const) expect(sendsAgain(sync(s), true)).toBe(false);
    expect(sendsAgain(null, true)).toBe(false);
    // It would stay unsent, and SRP already has the other.
    expect(sendsAgain(sync('NOT_SENT', 'OUTSIDE_WRITABLE_SCOPE'), true)).toBe(false);
    expect(sendsAgain(sync('FAILED', 'SAVE_CHANGED_OTHER_FIELDS'), true)).toBe(false);
  });
});

describe('a locality contact’s dot (#532)', () => {
  const dot = (s: ContactSync | null, value: string | null, fromSrp: boolean) => contactDot(s, { value, fromSrp });
  it('is green for SRP’s value', () => {
    expect(dot(null, 'old@example.org', true)).toEqual({ color: 'green', label: 'From SRP' });
  });
  it('is yellow on its way, even for a clear', () => {
    expect(dot(sync('ON_ITS_WAY'), 'lsa@example.org', false)).toEqual({ color: 'amber', label: 'On its way to SRP' });
    expect(dot(sync('ON_ITS_WAY'), null, false)?.color).toBe('amber');
  });
  it('is red, with the words behind it, for here only, a refusal or a failure', () => {
    expect(dot(sync('NOT_SENT'), 'lsa@example.org', false)).toEqual({ color: 'red', label: 'Here only, not sent to SRP' });
    expect(dot(sync('REFUSED', 'ANY'), 'lsa@example.org', false)).toEqual({ color: 'red', label: 'SRP refused this change. It stays here only.' });
    expect(dot(sync('FAILED'), 'lsa@example.org', false)?.color).toBe('red');
    expect(dot(sync('CONFLICT'), 'old@example.org', true)?.color).toBe('red');
  });
  it('is absent with nothing recorded and nothing to report', () => {
    expect(dot(null, null, false)).toBeNull();
  });
});
