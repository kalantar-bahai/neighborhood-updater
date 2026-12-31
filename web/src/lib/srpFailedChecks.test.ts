import { describe, expect, test } from 'vitest';
import type { SrpFailedCheck } from '@/lib/clusterNotebook';
import { checkOutcome, detailLines, failedLine, keepWaiting, retryWait, waitingFrom, withWaiting } from './srpFailedChecks';

const person = (id: string) => ({ id, firstName: 'Ana', familyName: id, middleNames: null, nickname: null, place: null, placeSync: null, inSrp: true });
const f = (id: string, failedAt = '2026-12-30T10:00:00Z', over: Partial<SrpFailedCheck> = {}): SrpFailedCheck =>
  ({ person: person(id), failedAt, reason: "SRP didn't answer", errorKind: 'TIMEOUT', errorDetail: 'read timed out after 30 s', retryAfter: null, ...over });

describe("People we couldn't read from SRP (#684, Q310)", () => {
  test('the line: the reason in plain words, then the date', () => {
    expect(failedLine(f('a'))).toBe("SRP didn't answer · Dec 30, 2026");
  });
  test('the details: the error kind and SRP-side detail, whichever there are', () => {
    expect(detailLines(f('a'))).toEqual(['TIMEOUT', 'read timed out after 30 s']);
    expect(detailLines(f('a', undefined, { errorKind: null, errorDetail: null }))).toEqual([]);
  });
  test('Try again waits out retryAfter, in whole minutes; null once it may be asked', () => {
    const now = new Date('2026-12-31T10:00:00Z');
    expect(retryWait(f('a'), now)).toBeNull();
    expect(retryWait(f('a', undefined, { retryAfter: '2026-12-31T09:59:00Z' }), now)).toBeNull();
    expect(retryWait(f('a', undefined, { retryAfter: '2026-12-31T10:07:30Z' }), now)).toBe('in 8 min');
    expect(retryWait(f('a', undefined, { retryAfter: '2026-12-31T10:00:20Z' }), now)).toBe('in 1 min');
  });
  test("what a check's status means for the row", () => {
    expect(['PENDING', 'RUNNING'].map(s => checkOutcome(s))).toEqual(['waiting', 'waiting']);
    expect(['DONE', 'NOT_FOUND'].map(s => checkOutcome(s))).toEqual(['read', 'read']);
    expect(checkOutcome('FAILED')).toBe('failed');
    expect(checkOutcome(null)).toBe('waiting');
  });
  test('someone being checked stays listed, as waiting, though cluster-notebook drops them once the check is queued', () => {
    const list = [f('b', '2026-12-30T11:00:00Z')];
    const waiting = { a: f('a', '2026-12-30T09:00:00Z') };
    expect(withWaiting(list, waiting).map(r => [r.check.person.id, r.waiting])).toEqual([['a', true], ['b', false]]);
    // Listed again while still waiting (a refresh raced the check): drawn once, as waiting.
    expect(withWaiting([f('a', '2026-12-30T09:00:00Z'), ...list], waiting).map(r => [r.check.person.id, r.waiting])).toEqual([['a', true], ['b', false]]);
    expect(withWaiting(null, {})).toEqual([]);
  });
});

// The owner tapped Try again and reloaded: cluster-notebook had dropped them while the check ran, so the card was gone.
// Each waiting row is kept in the browser, by cluster and person, until the check ends or a day has passed.
describe('waiting rows kept across a reload', () => {
  const now = new Date('2026-12-31T12:00:00Z');
  test('kept by cluster; another cluster sees none', () => {
    const raw = keepWaiting(null, 'North', { a: f('a') }, now);
    expect(Object.keys(waitingFrom(raw, 'North', now))).toEqual(['a']);
    expect(waitingFrom(raw, 'South', now)).toEqual({});
  });
  test('an emptied cluster is forgotten, others stay', () => {
    let raw = keepWaiting(null, 'North', { a: f('a') }, now);
    raw = keepWaiting(raw, 'South', { b: f('b') }, now);
    raw = keepWaiting(raw, 'North', {}, now);
    expect(waitingFrom(raw, 'North', now)).toEqual({});
    expect(Object.keys(waitingFrom(raw, 'South', now))).toEqual(['b']);
  });
  test('a row waits at most a day, from when Try again was tapped (not each save)', () => {
    const raw = keepWaiting(null, 'North', { a: f('a') }, now);
    const later = new Date(now.getTime() + 23 * 3600_000);
    const again = keepWaiting(raw, 'North', waitingFrom(raw, 'North', later), later);
    expect(Object.keys(waitingFrom(again, 'North', new Date(now.getTime() + 23.9 * 3600_000)))).toEqual(['a']);
    expect(waitingFrom(again, 'North', new Date(now.getTime() + 24.1 * 3600_000))).toEqual({});
  });
  test("what can't be read is nothing kept", () => {
    expect(waitingFrom('not json', 'North', now)).toEqual({});
    expect(waitingFrom('{"North":{"a":{"since":"x"}}}', 'North', now)).toEqual({});
  });
});
