import { describe, expect, test } from 'vitest';
import { serverTimer } from './serverTiming';

describe('serverTimer', () => {
  test('times each step and the whole request, in the Server-Timing format', async () => {
    let now = 100;
    const t = serverTimer(() => now);
    const value = await t.time('auth', async () => { now += 12.34; return 'ok'; });
    expect(value).toBe('ok');
    await t.time('query', async () => { now += 250; });
    now += 3;
    expect(t.header()).toBe('auth;dur=12.3, query;dur=250.0, total;dur=265.3');
  });
  test('a step that throws is still timed, and the error passes on', async () => {
    let now = 0;
    const t = serverTimer(() => now);
    await expect(t.time('perm', async () => { now += 5; throw new Error('denied'); })).rejects.toThrow('denied');
    expect(t.header()).toBe('perm;dur=5.0, total;dur=5.0');
  });
});
