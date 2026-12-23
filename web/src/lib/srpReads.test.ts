import { describe, expect, test } from 'vitest';
import type { SrpReadLocality } from './clusterNotebook/admin';
import { agoText, allLocalities, byName, firstChoice, canAsk, firstReadsText, groupRow, lastReadLine, openRead, readBlocker, readRow, refusalLines, askText, requestRow, sinceText, skipLines } from './srpReads';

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
  test('nothing to say without an open read', () => {
    expect(readRow(row({ lastDoneAt: '2026-12-02T19:00:00Z', lastStatus: 'done' }), now)).toEqual({ locality: 'Carrboro', note: null, tone: 'ok' });
  });

  test('a read under way or waiting', () => {
    expect(readRow(row({ openStatus: 'running' }), now).note).toBe('A read is running now.');
    expect(readRow(row({ openStatus: 'pending' }), now).note).toBe('A read is waiting to start.');
  });

  test('a paused read stands out, with its reason, and blocks reads', () => {
    expect(readRow(row({ openStatus: 'paused', pausedReason: 'SRP refused: example' }), now)).toEqual({
      locality: 'Carrboro', tone: 'paused',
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

  // #488: only for a read that is done; 0 and unknown say nothing.
  test('how many records a finished read left out', () => {
    const left = (leftOut: number | null, over: object = {}) => requestRow(req({ parts: [{ name: 'a', done: true, leftOut }, { name: 'b', done: true, leftOut: null }], ...over }), now).leftOut;
    expect(left(3)).toBe(3);
    expect(left(0)).toBeUndefined();
    expect(left(null)).toBeUndefined();
    expect(left(3, { status: 'running' })).toBeUndefined();
  });

  test('a finished read', () => {
    expect(requestRow(req(), now)).toEqual({
      id: 'r1', locality: 'Carrboro', what: 'Read', when: '1 hours ago'.replace('1 hours', '1 hour'), by: 'Ada Example',
      status: 'Done', detail: null, tone: 'ok', canResume: false, canAbandon: false, canCancel: false,
    });
  });

  test('a running read shows its progress in parts', () => {
    const parts = PARTS.map((name, i) => ({ name, done: i < 3 }));
    expect(requestRow(req({ status: 'running', finishedAt: null, currentPart: 'junior-youth-groups', parts, fullRosters: true }), now))
      .toEqual(expect.objectContaining({ what: 'Read, with full rosters', status: 'Running', detail: '3 of 7 parts · junior youth groups', progress: 3 / 7 }));
  });

  test('a paused read gives its reason, and can be resumed or abandoned', () => {
    expect(requestRow(req({ status: 'paused', pausedReason: 'SRP did not answer', finishedAt: null }), now))
      .toEqual(expect.objectContaining({ status: 'Paused', detail: 'SRP did not answer', tone: 'paused', canResume: true, canAbandon: true }));
  });

  // #554 (cluster-notebook #601): holdsAllReads says whether its stop holds every read, or only it waits.
  test('a paused read that holds every read says so', () => {
    expect(requestRow(req({ status: 'paused', pausedReason: 'Tagging stopped', holdsAllReads: true, finishedAt: null }), now).detail)
      .toBe('Tagging stopped · Holds every read.');
    expect(requestRow(req({ status: 'paused', pausedReason: null, holdsAllReads: true, finishedAt: null }), now).detail).toBe('Holds every read.');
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

  // #481: pending always means never started (cluster-notebook #511), whatever it is waiting for.
  test('a waiting request can be cancelled, and nothing else', () => {
    const can = (o: object, blocker: Parameters<typeof requestRow>[2] = null) => requestRow(req({ startedAt: null, finishedAt: null, ...o }), now, blocker);
    const yes = expect.objectContaining({ canCancel: true, canAbandon: false, canResume: false });
    expect(can({ status: 'pending' })).toEqual(yes);
    expect(can({ status: 'pending', kind: 'COUNT' })).toEqual(yes);
    expect(can({ status: 'pending', kind: 'LOCALITY_IMPORT' })).toEqual(yes);
    expect(can({ status: 'pending', sendingChangesSince: '2026-12-03T19:59:00Z' })).toEqual(yes);
    expect(can({ status: 'pending' }, { kind: 'running', locality: 'Durham' })).toEqual(yes);
    for (const status of ['running', 'paused', 'failed', 'done', 'abandoned']) expect(can({ status }).canCancel).toBe(false);
  });
  test('abandoned before it started reads Cancelled', () => {
    expect(requestRow(req({ status: 'abandoned', startedAt: null }), now).status).toBe('Cancelled');
    expect(requestRow(req({ status: 'abandoned' }), now).status).toBe('Abandoned');
  });

  test('who asked: the schedule and the worker command read as words', () => {
    expect(requestRow(req({ requestedBy: 'schedule' }), now).by).toBe('the schedule');
    expect(requestRow(req({ requestedBy: 'worker-cli' }), now).by).toBe('the worker');
    expect(requestRow(req({ requestedBy: null }), now).by).toBeNull();
  });
});

// Confirmed with cluster-notebook 2026-12-05: one worker runs one read at a time, across all localities and clusters, oldest
// first. A pause that holds every read (holdsAllReads, cluster-notebook #601) blocks them all until resumed or abandoned.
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

  test('readBlocker finds a pause that holds every read, but not other pauses', () => {
    expect(readBlocker([row({ openStatus: 'paused', pausedReason: 'Tagging stopped', holdsAllReads: true })], []))
      .toEqual({ kind: 'holding', locality: 'Carrboro' });
    expect(readBlocker([], [req({ locality: 'Carrboro', status: 'paused', holdsAllReads: true })])).toEqual({ kind: 'holding', locality: 'Carrboro' });
    expect(readBlocker([row({ openStatus: 'paused', pausedReason: 'tagging stopped' })], [])).toBeNull();
    expect(readBlocker([row()], [req()])).toBeNull();
  });

  test('a running read wins over a pause that holds every read', () => {
    expect(readBlocker([row({ openStatus: 'paused', holdsAllReads: true }), row({ locality: 'Durham', openStatus: 'running' })], []))
      .toEqual({ kind: 'running', locality: 'Durham' });
  });

  test('queued behind a running read: no suspended-worker warning, however long it waits', () => {
    const blocker = { kind: 'running' as const, locality: 'Carrboro' };
    expect(readRow(row({ locality: 'Chapel Hill', ...pending }), now, blocker))
      .toEqual(expect.objectContaining({ tone: 'ok', note: 'A read is queued: it starts after the Carrboro read finishes.' }));
    expect(requestRow(req(), now, blocker))
      .toEqual(expect.objectContaining({ status: 'Queued', detail: 'Starts after the Carrboro read finishes.', tone: 'ok' }));
  });

  test('held by a pause that holds every read: says which read must be resumed or abandoned', () => {
    const blocker = { kind: 'holding' as const, locality: 'Carrboro' };
    expect(readRow(row({ locality: 'Chapel Hill', ...pending }), now, blocker))
      .toEqual(expect.objectContaining({ tone: 'warn', note: 'A read is waiting: the Carrboro read is paused and must be resumed or abandoned first.' }));
    expect(requestRow(req(), now, blocker))
      .toEqual(expect.objectContaining({ status: 'Waiting', detail: 'The Carrboro read is paused and must be resumed or abandoned first.', tone: 'warn' }));
  });

  test('a pause that holds every read says so; another holds only its locality', () => {
    expect(readRow(row({ openStatus: 'paused', pausedReason: 'Tagging stopped', holdsAllReads: true }), now).note)
      .toBe('A read is paused: Tagging stopped. No reads run, of any locality, until it is resumed or abandoned.');
    expect(readRow(row({ openStatus: 'paused', pausedReason: 'tagging stopped' }), now).note)
      .toBe('A read is paused: tagging stopped. No reads of this locality run until it is resumed or abandoned.');
  });

  test('openRead carries the open request\'s holdsAllReads', () => {
    const l = { locality: 'Carrboro', readable: true, firstReadDone: true, handMadePlaces: [], lastCount: null,
      openRequest: req({ locality: 'Carrboro', status: 'paused', holdsAllReads: true }) };
    expect(openRead(l, []).holdsAllReads).toBe(true);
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

// na #468 (owner 2026-12-18): a Locality menu, a Read menu and one button.
describe('the localities to ask for', () => {
  const place = (locality: string, o: Partial<SrpReadLocality> = {}): SrpReadLocality =>
    ({ locality, readable: true, firstReadDone: true, handMadePlaces: [], openRequest: null, lastCount: null, ...o });
  const request = (o: object) => ({
    id: 'r1', cluster: 'North', locality: 'Durham', fullRosters: false, status: 'paused', pausedReason: 'Check the 12 neighborhoods', error: null,
    requestedAt: '2026-12-03T19:00:00Z', startedAt: '2026-12-03T19:05:00Z', finishedAt: null, requestedBy: 'Ada Example', currentPart: null, parts: [], ...o,
  });
  const all = [place('Carrboro'), place('Durham', { firstReadDone: false }), place('Hillsborough', { handMadePlaces: ['Oak Glen'] }), place('Apex', { readable: false, firstReadDone: false })];

  test('all localities: those never read too, but not those with hand-made neighborhoods', () => {
    expect(allLocalities(all, 'EVERYTHING')).toEqual({ ask: ['Carrboro', 'Durham'], handMade: ['Hillsborough'], open: [], notOpen: ['Apex'] });
  });
  test('all localities: not the ones with a request open, for a count too', () => {
    const open = [place('Carrboro', { openRequest: request({}) as never }), place('Chapel Hill')];
    expect(allLocalities(open, 'EVERYTHING')).toEqual({ ask: ['Chapel Hill'], handMade: [], open: ['Carrboro'], notOpen: [] });
    expect(allLocalities(open, 'COUNT')).toEqual({ ask: ['Chapel Hill'], handMade: [], open: ['Carrboro'], notOpen: [] });
  });
  // cluster-notebook #500: what was asked for; null when only the worker's command could have asked for it.
  test('a request says what was asked for', () => {
    const what = (o: object) => requestRow(request({ status: 'done', kind: 'READ', ...o }) as never, now).what;
    expect(what({ what: 'NEIGHBOURHOODS' })).toBe('Neighborhoods');
    expect(what({ what: 'ROSTERS' })).toBe('Participants only');
    expect(what({ what: 'EVERYTHING', fullRosters: true })).toBe('Everything, with full rosters');
    expect(what({ what: null })).toBe('Read');
    expect(what({ kind: 'LOCALITY_IMPORT' })).toBe('Cluster and localities');
  });
  // Owner 2026-12-18: every locality held can be chosen, alphabetical, whatever is to be read.
  test('the menu: every locality, by name; the first that can be read is chosen at the start', () => {
    expect(byName(all).map(l => l.locality)).toEqual(['Apex', 'Carrboro', 'Durham', 'Hillsborough']);
    expect(firstChoice(all)).toBe('Carrboro');
    expect(firstChoice([all[3]])).toBe('Apex');
    expect(firstChoice([])).toBeUndefined();
  });
  test('a count: every locality held', () => {
    expect(allLocalities(all, 'COUNT')).toEqual({ ask: ['Apex', 'Carrboro', 'Durham', 'Hillsborough'], handMade: [], open: [], notOpen: [] });
    expect(canAsk(all[3], 'COUNT')).toBe(true);
    expect(canAsk(all[3], 'ROSTERS')).toBe(false);
  });

  test('the last-read line: one locality, never read, or the oldest of all', () => {
    const reads = [row({ locality: 'Carrboro', lastDoneAt: '2026-12-02T19:00:00Z', lastRostersReadAt: '2026-11-20T20:00:00Z' }), row({ locality: 'Hillsborough', lastDoneAt: '2026-11-30T19:00:00Z' })];
    expect(lastReadLine(reads, 'Carrboro', now)).toBe('Last read: 1 day ago · Participants: 13 days ago');
    expect(lastReadLine(reads, 'Hillsborough', now)).toBe('Last read: 3 days ago · Participants: never');
    expect(lastReadLine(reads, 'Durham', now)).toBe('Never read');
    expect(lastReadLine(reads, null, now)).toBe('Oldest: Hillsborough, 3 days ago');
    expect(lastReadLine([], null, now)).toBe('Never read');
  });

  test('the open read of a locality never read before: from its request', () => {
    const r = openRead(place('Durham', { openRequest: request({}) as never }), []);
    expect(r).toMatchObject({ locality: 'Durham', openStatus: 'paused', openRequestId: 'r1', pausedReason: 'Check the 12 neighborhoods', lastDoneAt: null });
    expect(openRead(place('Carrboro'), [row({ lastDoneAt: 'x' })])).toMatchObject({ lastDoneAt: 'x', openStatus: null, openRequestId: null });
  });

  test('a cluster read: what changed, without zeros; names only for what needs a look', () => {
    const none = { added: [], updated: [], clusterUpdated: false, notInSrp: [], skipped: [] };
    const line = (o: object) => requestRow(request({ kind: 'LOCALITY_IMPORT', locality: 'localities: every one not held', status: 'done', pausedReason: null, clusterRead: { ...none, ...o } }) as never, now);
    expect(line({})).toMatchObject({ status: 'Cluster and localities', locality: null, what: 'no changes' });
    expect(line({ added: ['Apex', 'Cary'], updated: ['Durham'] }).what).toBe('2 added · 1 updated');
    expect(line({ clusterUpdated: true }).what).toBe('cluster details updated');
    expect(line({ notInSrp: ['Elm Court'], skipped: ['Apex', 'Cary'] }).what).toBe('1 no longer in SRP: Elm Court · 2 skipped: Apex, Cary');
    expect(requestRow(request({ kind: 'LOCALITY_IMPORT', locality: 'localities: x', status: 'running', pausedReason: null }) as never, now)).toMatchObject({ status: 'Running', locality: null, what: 'Cluster and localities' });
  });
  test('a read waiting behind an update of the cluster and locality details says so', () => {
    const running = request({ kind: 'LOCALITY_IMPORT', locality: 'localities: x', status: 'running', pausedReason: null });
    expect(requestRow(request({ status: 'pending', startedAt: null }) as never, now, readBlocker([], [running as never])).detail).toBe('Starts after the cluster and locality details are updated.');
  });
  // #480: the button says what it will do; null: all localities.
  test('the button names what it asks for', () => {
    expect(askText('Cary', 'EVERYTHING')).toBe('Read Cary');
    expect(askText('Cary', 'ROSTERS')).toBe('Read Cary');
    expect(askText('Cary', 'COUNT')).toBe('Count Cary');
    expect(askText(null, 'ACTIVITIES')).toBe('Read all localities');
    expect(askText(null, 'COUNT')).toBe('Count all localities');
  });
  test('refusals for several localities: each reason once, with its localities', () => {
    expect(refusalLines([{ locality: 'Apex', error: 'Read it first.' }, { locality: 'Cary', error: 'Other.' }, { locality: 'Durham', error: 'Read it first.' }]))
      .toEqual(['Apex, Durham: Read it first.', 'Cary: Other.']);
  });

  test('a count: its result on one line, with no names; before it is done, what it is', () => {
    const count = { requestId: 'r1', focusNeighbourhoods: ['Oak Glen', 'Elm Court'], people: 340, untaggedPeople: 12, childrensClasses: 3, juniorYouthGroups: 2, studyCircles: 4 };
    const done = request({ kind: 'COUNT', status: 'done', pausedReason: null });
    expect(requestRow(done as never, now, null, count)).toMatchObject({ status: 'Count', what: '2 neighborhoods · 340 people (12 not tagged) · 9 activities', tone: 'ok' });
    // A later count replaced this one's result.
    expect(requestRow(done as never, now, null, { ...count, requestId: 'r9' })).toMatchObject({ status: 'Done', what: 'Count' });
    expect(requestRow(request({ kind: 'COUNT', status: 'running' }) as never, now)).toMatchObject({ status: 'Running', what: 'Count', detail: null });
  });
});

// #554 (cluster-notebook #596/#601): a read of every locality of a cluster, as one group.
describe('a cluster read', () => {
  const counts = { pending: 0, running: 0, paused: 0, failed: 0, done: 0, abandoned: 0 };
  const r = (locality: string, status: string) => ({
    id: `q-${locality}`, cluster: 'C', locality, fullRosters: true, status, pausedReason: null, error: null,
    requestedAt: '2026-12-03T19:40:00Z', startedAt: null, finishedAt: null, requestedBy: 'Ada Example', currentPart: null, parts: [], groupId: 'g1',
  });
  const group = (over: object = {}) => ({
    id: 'g1', requestedAt: '2026-12-03T19:40:00Z', requestedBy: 'Ada Example', what: 'EVERYTHING' as const, fullRosters: true,
    requests: [r('Alder', 'done'), r('Birch', 'running'), r('Cedar', 'pending')], skipped: [],
    counts: { ...counts, done: 1, running: 1, pending: 1 }, done: false, ...over,
  });

  test('its progress: localities done, and which is running', () => {
    expect(groupRow(group(), now)).toEqual(expect.objectContaining({
      id: 'g1', locality: 'All localities', what: 'Everything, with full rosters', status: 'Running', when: '20 min ago', by: 'Ada Example',
      detail: '1 of 3 localities done · running: Birch', progress: 1 / 3, tone: 'ok', canResume: false, canAbandon: false, canCancel: false,
    }));
  });

  test('a paused or failed locality shows on the group', () => {
    const paused = group({ requests: [r('Alder', 'done'), r('Birch', 'paused'), r('Cedar', 'pending')], counts: { ...counts, done: 1, paused: 1, pending: 1 } });
    expect(groupRow(paused, now)).toEqual(expect.objectContaining({ status: 'Paused', detail: '1 of 3 localities done · paused: Birch', tone: 'paused' }));
    const failed = group({ requests: [r('Alder', 'done'), r('Birch', 'failed')], counts: { ...counts, done: 1, failed: 1 }, done: true });
    expect(groupRow(failed, now)).toEqual(expect.objectContaining({ status: 'Done', detail: '1 of 2 localities done · failed: Birch', tone: 'warn' }));
    expect(groupRow(failed, now).progress).toBeUndefined();
  });

  test('waiting, and done', () => {
    expect(groupRow(group({ requests: [r('Alder', 'pending')], counts: { ...counts, pending: 1 } }), now))
      .toEqual(expect.objectContaining({ status: 'Waiting', detail: '0 of 1 localities done' }));
    expect(groupRow(group({ what: 'ACTIVITIES', fullRosters: false, requests: [r('Alder', 'done')], counts: { ...counts, done: 1 }, done: true }), now))
      .toEqual(expect.objectContaining({ status: 'Done', what: 'Activities', detail: '1 of 1 localities done', tone: 'ok' }));
  });

  test('what it left out, each reason once with its localities', () => {
    expect(skipLines([
      { locality: 'Alder', reason: 'REQUEST_OPEN' }, { locality: 'Birch', reason: 'NOT_READABLE' }, { locality: 'Cedar', reason: 'REQUEST_OPEN' },
      { locality: 'Dogwood', reason: 'HAND_MADE_PLACES' }, { locality: 'Elm', reason: 'EARLIER_PART_NEVER_READ' },
    ], 'ACTIVITIES')).toEqual([
      'Skipped, already asked for: Alder, Cedar.',
      'Skipped, not open for reading yet: 1.',
      'Skipped, hand-made neighborhoods: Dogwood.',
      'Skipped, read neighborhoods and people first: Elm.',
    ]);
    expect(skipLines([{ locality: 'Elm', reason: 'EARLIER_PART_NEVER_READ' }], 'ROSTERS')).toEqual(['Skipped, read neighborhoods, people and activities first: Elm.']);
    expect(skipLines([], 'EVERYTHING')).toEqual([]);
  });
});

// #559: before a read of all localities, how many of them it reads for the first time (cluster-notebook's plan).
test('firstReadsText: nothing for none', () => {
  expect(firstReadsText(3)).toBe('Includes 3 first reads.');
  expect(firstReadsText(1)).toBe('Includes 1 first read.');
  expect(firstReadsText(0)).toBeNull();
  expect(firstReadsText(null)).toBeNull();
});
