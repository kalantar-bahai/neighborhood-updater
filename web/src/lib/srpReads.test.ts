import { describe, expect, test } from 'vitest';
import { readRow, sinceText } from './srpReads';

const now = new Date('2026-12-03T20:00:00Z');
const row = (over: object = {}) => ({
  cluster: 'NC-215 Triangle', locality: 'Carrboro', lastFinishedAt: null, lastStatus: null, lastDoneAt: null,
  lastFullRostersAt: null, lastRequestedBy: null, openStatus: null, pausedReason: null, ...over,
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
      .toEqual({ locality: 'Carrboro', lastRead: '1 day ago', rosters: '13 days ago', note: null, tone: 'ok' });
  });

  test('never read', () => {
    expect(readRow(row(), now)).toEqual({ locality: 'Carrboro', lastRead: 'never', rosters: 'never', note: null, tone: 'ok' });
  });

  test('a read under way or waiting', () => {
    expect(readRow(row({ openStatus: 'running' }), now).note).toBe('A read is running now.');
    expect(readRow(row({ openStatus: 'pending' }), now).note).toBe('A read is waiting to start.');
  });

  test('a paused read stands out, with its reason, and blocks reads', () => {
    expect(readRow(row({ openStatus: 'paused', pausedReason: 'SRP refused: example' }), now)).toEqual({
      locality: 'Carrboro', lastRead: 'never', rosters: 'never', tone: 'paused',
      note: 'A read is paused: SRP refused: example. No reads of this locality run until an administrator resumes or abandons it.',
    });
  });

  test('the last read failed or was abandoned since the last good one', () => {
    expect(readRow(row({ lastStatus: 'failed', lastFinishedAt: '2026-12-03T18:00:00Z', lastDoneAt: '2026-12-01T20:00:00Z' }), now))
      .toEqual(expect.objectContaining({ note: 'The last read failed (2 hours ago).', tone: 'warn' }));
    expect(readRow(row({ lastStatus: 'abandoned', lastFinishedAt: '2026-12-03T18:00:00Z' }), now).note).toBe('The last read was abandoned (2 hours ago).');
  });
});
