import { describe, expect, test } from 'vitest';
import { agoText, readBlocker, readRow, requestRow, sinceText } from './srpReads';

const now = new Date('2026-12-03T20:00:00Z');
const row = (over: object = {}) => ({
  cluster: 'NC-215 Triangle', locality: 'Carrboro', lastFinishedAt: null, lastStatus: null, lastDoneAt: null,
  lastFullRostersAt: null, lastRostersReadAt: null, lastRequestedBy: null, openStatus: null, pausedReason: null,
  openRequestId: null, openRequestedAt: null, openStartedAt: null, ...over,
});

describe('sinceText', () => {
  test('how long ago, in plain words', () => {
    expect(sinceText('2026-12-03T19:58:00Z', now)).toBe('just now');
    expect(sinceText('2026-12-03T18:00:00Z', now)).toBe('2 hours ago');
    expect(sinceText('2026-12-02T19:00:00Z', now)).toBe('1 day ago');
    expect(sinceText('2026-11-20T20:00:00Z', now)).toBe('13 days ago');
    expect(sinceText(null, now)).toBe('never');
  });
});

describe('readRow', () => {
  test('the last good read and the last full roster read', () => {
    expect(readRow(row({ lastDoneAt: '2026-12-02T19:00:00Z', lastFullRostersAt: '2026-11-20T20:00:00Z', lastStatus: 'done', lastFinishedAt: '2026-12-02T19:00:00Z' }), now))
      .toEqual({ locality: 'Carrboro', lastRead: '1 day ago', rosters: '13 days ago', rostersRead: 'never', rostersHint: 'Rosters have never been read, so activity lists are empty or out of date.', note: null, tone: 'ok' });
  });

  test('never read', () => {
    expect(readRow(row(), now)).toEqual({ locality: 'Carrboro', lastRead: 'never', rosters: 'never', rostersRead: 'never', rostersHint: null, note: null, tone: 'ok' });
  });

  test('a read under way or waiting', () => {
    expect(readRow(row({ openStatus: 'running' }), now).note).toBe('A read is running now.');
    expect(readRow(row({ openStatus: 'pending' }), now).note).toBe('A read is waiting to start.');
  });

  test('a paused read stands out, with its reason, and blocks reads', () => {
    expect(readRow(row({ openStatus: 'paused', pausedReason: 'SRP refused: example' }), now)).toEqual({
      locality: 'Carrboro', lastRead: 'never', rosters: 'never', rostersRead: 'never', rostersHint: null, tone: 'paused',
      note: 'A read is paused: SRP refused: example. No reads of this locality run until it is resumed or abandoned.',
    });
  });

  test('the last read failed or was abandoned since the last good one', () => {
    expect(readRow(row({ lastStatus: 'failed', lastFinishedAt: '2026-12-03T18:00:00Z', lastDoneAt: '2026-12-01T20:00:00Z' }), now))
      .toEqual(expect.objectContaining({ note: 'The last read failed (2 hours ago).', tone: 'warn' }));
    expect(readRow(row({ lastStatus: 'abandoned', lastFinishedAt: '2026-12-03T18:00:00Z' }), now).note).toBe('The last read was abandoned (2 hours ago).');
  });
});

describe('a read waiting for the worker (#311, #315)', () => {
  test('says how long it has waited, with no warning for the first half hour', () => {
    expect(readRow(row({ openStatus: 'pending', openRequestedAt: '2026-12-03T19:48:00Z', openStartedAt: null }), now))
      .toEqual(expect.objectContaining({ tone: 'ok', note: 'A read has been waiting 12 min.' }));
    expect(readRow(row({ openStatus: 'pending', openRequestedAt: '2026-12-03T19:31:00Z', openStartedAt: null }), now).tone).toBe('ok');
  });

  test('after 30 minutes: the worker may be busy sending changes, or suspended (plain, not a warning)', () => {
    expect(readRow(row({ openStatus: 'pending', openRequestedAt: '2026-12-03T19:30:00Z', openStartedAt: null }), now))
      .toEqual(expect.objectContaining({ tone: 'ok', note: 'A read has been waiting 30 min. The worker may be busy sending changes, or suspended.' }));
    expect(readRow(row({ openStatus: 'pending', openRequestedAt: '2026-12-03T18:15:00Z', openStartedAt: null }), now).note)
      .toBe('A read has been waiting 1 h 45 min. The worker may be busy sending changes, or suspended.');
  });

  test('just asked for: waiting to start', () => {
    expect(readRow(row({ openStatus: 'pending', openRequestedAt: '2026-12-03T19:59:40Z', openStartedAt: null }), now).note)
      .toBe('A read is waiting to start.');
    expect(readRow(row({ openStatus: 'pending', openRequestedAt: '2026-12-03T19:58:30Z', openStartedAt: null }), now).note)
      .toBe('A read has been waiting 1 min.');
  });
});

describe('agoText', () => {
  test('minutes for recent requests, then the same words as sinceText', () => {
    expect(agoText('2026-12-03T19:59:40Z', now)).toBe('just now');
    expect(agoText('2026-12-03T19:57:00Z', now)).toBe('3 min ago');
    expect(agoText('2026-12-03T18:00:00Z', now)).toBe('2 hours ago');
  });
});

describe('requestRow', () => {
  const PARTS = ['focus-neighbourhoods', 'focus-neighbourhood-dg-summary', 'childrens-classes', 'junior-youth-groups', 'study-circles', 'individuals', 'activity-rosters'];
  const req = (over: object = {}) => ({
    id: 'r1', cluster: 'NC-215 Triangle', locality: 'Carrboro', fullRosters: false, status: 'done', pausedReason: null, error: null,
    requestedAt: '2026-12-03T19:00:00Z', startedAt: '2026-12-03T19:01:00Z', finishedAt: '2026-12-03T19:11:00Z',
    requestedBy: 'Ada Example', currentPart: null, parts: PARTS.map(name => ({ name, done: true })), ...over,
  });

  test('a finished read', () => {
    expect(requestRow(req(), now)).toEqual({
      id: 'r1', locality: 'Carrboro', what: 'Read', when: '1 hours ago'.replace('1 hours', '1 hour'), by: 'Ada Example',
      status: 'Done', detail: null, tone: 'ok', canResume: false, canAbandon: false,
    });
  });

  test('a running read shows its progress in parts', () => {
    const parts = PARTS.map((name, i) => ({ name, done: i < 3 }));
    expect(requestRow(req({ status: 'running', finishedAt: null, currentPart: 'junior-youth-groups', parts, fullRosters: true }), now))
      .toEqual(expect.objectContaining({ what: 'Read with full rosters', status: 'Running', detail: '3 of 7 parts · junior youth groups', progress: 3 / 7 }));
  });

  test('a paused read gives its reason, and can be resumed or abandoned', () => {
    expect(requestRow(req({ status: 'paused', pausedReason: 'tagging stopped', finishedAt: null }), now))
      .toEqual(expect.objectContaining({ status: 'Paused', detail: 'tagging stopped', tone: 'paused', canResume: true, canAbandon: true }));
  });

  test('a failed read gives its error, and can be resumed', () => {
    expect(requestRow(req({ status: 'failed', error: 'SRP timed out' }), now))
      .toEqual(expect.objectContaining({ status: 'Failed', detail: 'SRP timed out', tone: 'warn', canResume: true, canAbandon: false }));
  });

  test('a pending read says how long it has waited, and after 30 minutes why it might be slow', () => {
    expect(requestRow(req({ status: 'pending', requestedAt: '2026-12-03T19:50:00Z', startedAt: null, finishedAt: null }), now))
      .toEqual(expect.objectContaining({ status: 'Waiting 10 min', detail: null, tone: 'ok' }));
    expect(requestRow(req({ status: 'pending', requestedAt: '2026-12-03T19:59:40Z', startedAt: null, finishedAt: null }), now))
      .toEqual(expect.objectContaining({ status: 'Waiting', detail: null, tone: 'ok' }));
    expect(requestRow(req({ status: 'pending', requestedAt: '2026-12-03T19:15:00Z', startedAt: null, finishedAt: null }), now))
      .toEqual(expect.objectContaining({ status: 'Waiting 45 min', detail: 'The worker may be busy sending changes, or suspended.', tone: 'ok' }));
  });

  test('who asked: the schedule and the worker command read as words', () => {
    expect(requestRow(req({ requestedBy: 'schedule' }), now).by).toBe('the schedule');
    expect(requestRow(req({ requestedBy: 'worker-cli' }), now).by).toBe('the worker');
    expect(requestRow(req({ requestedBy: null }), now).by).toBeNull();
  });
});

// Confirmed with cluster-notebook 2026-12-05: one worker runs one read at a time, across all localities and clusters, oldest
// first. A pause for "tagging stopped" blocks every read until it is resumed or abandoned.
describe('a pending read behind another (#313)', () => {
  const pending = { openStatus: 'pending', openRequestedAt: '2026-12-03T19:40:00Z', openStartedAt: null };
  const req = (over: object = {}) => ({
    id: 'q1', cluster: 'NC-215 Triangle', locality: 'Chapel Hill', fullRosters: false, status: 'pending', pausedReason: null, error: null,
    requestedAt: '2026-12-03T19:40:00Z', startedAt: null, finishedAt: null, requestedBy: 'Ada Example', currentPart: null, parts: [], ...over,
  });

  test('readBlocker finds the running read, from the requests or the localities', () => {
    expect(readBlocker([], [req({ id: 'r', locality: 'Carrboro', status: 'running', startedAt: '2026-12-03T19:41:00Z' })]))
      .toEqual({ kind: 'running', locality: 'Carrboro' });
    expect(readBlocker([row({ openStatus: 'running' })], [])).toEqual({ kind: 'running', locality: 'Carrboro' });
  });

  test('readBlocker finds a tagging-stopped pause, but not other pauses', () => {
    expect(readBlocker([row({ openStatus: 'paused', pausedReason: 'tagging stopped: SRP refused a tag' })], []))
      .toEqual({ kind: 'tagging', locality: 'Carrboro' });
    expect(readBlocker([row({ openStatus: 'paused', pausedReason: 'SRP did not answer' })], [])).toBeNull();
    expect(readBlocker([row()], [req()])).toBeNull();
  });

  test('a running read wins over a tagging-stopped pause', () => {
    expect(readBlocker([row({ openStatus: 'paused', pausedReason: 'tagging stopped' }), row({ locality: 'Durham', openStatus: 'running' })], []))
      .toEqual({ kind: 'running', locality: 'Durham' });
  });

  test('queued behind a running read: no suspended-worker warning, however long it waits', () => {
    const blocker = { kind: 'running' as const, locality: 'Carrboro' };
    expect(readRow(row({ locality: 'Chapel Hill', ...pending }), now, blocker))
      .toEqual(expect.objectContaining({ tone: 'ok', note: 'A read is queued: it starts after the Carrboro read finishes.' }));
    expect(requestRow(req(), now, blocker))
      .toEqual(expect.objectContaining({ status: 'Queued', detail: 'Starts after the Carrboro read finishes.', tone: 'ok' }));
  });

  test('held by a tagging-stopped pause: says which read must be resumed or abandoned', () => {
    const blocker = { kind: 'tagging' as const, locality: 'Carrboro' };
    expect(readRow(row({ locality: 'Chapel Hill', ...pending }), now, blocker))
      .toEqual(expect.objectContaining({ tone: 'warn', note: 'A read is waiting: the Carrboro read is paused (tagging stopped) and must be resumed or abandoned first.' }));
    expect(requestRow(req(), now, blocker))
      .toEqual(expect.objectContaining({ status: 'Waiting', detail: 'The Carrboro read is paused (tagging stopped) and must be resumed or abandoned first.', tone: 'warn' }));
  });

  test('a tagging-stopped pause says it holds every read, not just its locality', () => {
    expect(readRow(row({ openStatus: 'paused', pausedReason: 'tagging stopped: SRP refused a tag' }), now).note)
      .toBe('A read is paused: tagging stopped: SRP refused a tag. No reads run, of any locality, until it is resumed or abandoned.');
  });

  test('nothing ahead of it: says how long it has waited', () => {
    expect(readRow(row(pending), now, null).note).toBe('A read has been waiting 20 min.');
    expect(requestRow(req(), now, null)).toEqual(expect.objectContaining({ status: 'Waiting 20 min', detail: null }));
  });
});

// Confirmed with cluster-notebook 2026-12-06 (their #302): sendingChangesSince is set on the read the worker steps next
// while it sends queued changes first, and cleared when the read's step starts.
describe('the worker sending queued changes before a read (#317)', () => {
  const req = (over: object = {}) => ({
    id: 'q1', cluster: 'NC-215 Triangle', locality: 'Chapel Hill', fullRosters: false, status: 'pending', pausedReason: null, error: null,
    requestedAt: '2026-12-03T19:15:00Z', startedAt: null, finishedAt: null, requestedBy: 'Ada Example', currentPart: null, parts: [],
    sendingChangesSince: null, ...over,
  });

  test('a pending request says the worker is sending changes, with no busy-or-suspended hint', () => {
    expect(requestRow(req({ sendingChangesSince: '2026-12-03T19:57:00Z' }), now))
      .toEqual(expect.objectContaining({ status: 'Sending changes', detail: 'Sending queued changes before the read… (3 min so far)', tone: 'ok' }));
    expect(requestRow(req({ sendingChangesSince: '2026-12-03T19:59:40Z' }), now).detail).toBe('Sending queued changes before the read…');
  });

  test('without the field (null or an older server), it is still a waiting read', () => {
    expect(requestRow(req(), now).status).toBe('Waiting 45 min');
    const older: Record<string, unknown> = req();
    delete older.sendingChangesSince;
    expect(requestRow(older as never, now).status).toBe('Waiting 45 min');
  });

  test('a running read between parts says so next to its progress', () => {
    const parts = ['a', 'b', 'c'].map((name, i) => ({ name, done: i < 1 }));
    expect(requestRow(req({ status: 'running', startedAt: '2026-12-03T19:20:00Z', currentPart: 'b', parts, sendingChangesSince: '2026-12-03T19:58:00Z' }), now))
      .toEqual(expect.objectContaining({ status: 'Running', detail: '1 of 3 parts · sending queued changes first', progress: 1 / 3 }));
  });

  test('a read the worker has taken up holds the others, like a running one', () => {
    expect(readBlocker([], [req({ id: 's1', locality: 'Eastfield', sendingChangesSince: '2026-12-03T19:57:00Z' }), req({ id: 'w1' })]))
      .toEqual({ kind: 'running', locality: 'Eastfield' });
  });

  test("the locality's note follows its open request", () => {
    const pending = row({ locality: 'Chapel Hill', openStatus: 'pending', openRequestId: 'q1', openRequestedAt: '2026-12-03T19:15:00Z', openStartedAt: null });
    expect(readRow(pending, now, null, '2026-12-03T19:57:00Z'))
      .toEqual(expect.objectContaining({ tone: 'ok', note: 'Sending queued changes before the read… (3 min so far)' }));
    expect(readRow(row({ openStatus: 'running' }), now, null, '2026-12-03T19:57:00Z').note)
      .toBe('A read is running now; sending queued changes before its next part.');
    expect(readRow(pending, now, null, null).note).toBe('A read has been waiting 45 min. The worker may be busy sending changes, or suspended.');
  });
});

describe('readRow rosters', () => {
  const now = new Date('2026-12-06T20:00:00Z');
  test('shows when the rosters were last read', () => {
    const r = readRow(row({ lastDoneAt: '2026-12-06T10:00:00Z', lastRostersReadAt: '2026-12-06T10:00:00Z', lastStatus: 'done' }), now);
    expect(r.rostersRead).toBe('10 hours ago');
    expect(r.rostersHint).toBeNull();
  });
  test('hints when later reads skipped the rosters', () => {
    const r = readRow(row({ lastDoneAt: '2026-12-06T10:00:00Z', lastRostersReadAt: '2026-12-03T10:00:00Z', lastStatus: 'done' }), now);
    expect(r.rostersHint).toBe('Later reads skipped the rosters, so activity lists are as of 3 days ago.');
  });
  test('hints when the rosters were never read', () => {
    const r = readRow(row({ lastDoneAt: '2026-12-06T10:00:00Z', lastStatus: 'done' }), now);
    expect(r.rostersRead).toBe('never');
    expect(r.rostersHint).toBe('Rosters have never been read, so activity lists are empty or out of date.');
  });
  test('gives no hint before any read', () => {
    expect(readRow(row({}), now).rostersHint).toBeNull();
  });
});
