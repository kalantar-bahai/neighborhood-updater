import { describe, expect, test } from 'vitest';
import type { PersonSrpActivities } from './clusterNotebook';
import { followSrpCheck, SRP_POLL_LIMIT_MS, SRP_POLL_MS, type SrpFollow } from './srpCheckFollow';

const check = (status: PersonSrpActivities['status']): PersonSrpActivities =>
  ({ status, requestedAt: '2026-12-12T10:00:00Z', startedAt: null, checkedAt: null, error: null, entries: [], books: [] });

// A fake clock: wait() moves time on; ask and read answer from scripts and count their calls.
function harness(askAnswers: SrpFollow[], readAnswers: SrpFollow[]) {
  let t = 0; let asks = 0; let reads = 0; const shown: SrpFollow[] = [];
  const deps = {
    ask: async () => askAnswers[Math.min(asks++, askAnswers.length - 1)],
    read: async () => readAnswers[Math.min(reads++, readAnswers.length - 1)],
    wait: async (ms: number) => { t += ms; },
    now: () => t, live: () => true, show: (f: SrpFollow) => { shown.push(f); },
  };
  return { deps, shown, counts: () => ({ asks, reads, t }) };
}
const ok = (s: PersonSrpActivities['status']): SrpFollow => ({ s: check(s), error: null, gaveUp: false });

describe('followSrpCheck (#368)', () => {
  test('asks once, then only reads; a failure between polls is shown and polling stops', async () => {
    const h = harness([ok('PENDING')], [ok('RUNNING'), ok('FAILED'), ok('PENDING')]);
    await followSrpCheck(h.deps);
    expect(h.counts().asks).toBe(1);
    expect(h.counts().reads).toBe(2);
    expect(h.shown.at(-1)?.s?.status).toBe('FAILED');
  });
  test('stops at DONE and at NOT_FOUND', async () => {
    for (const end of ['DONE', 'NOT_FOUND'] as const) {
      const h = harness([ok('PENDING')], [ok(end)]);
      await followSrpCheck(h.deps);
      expect(h.counts()).toMatchObject({ asks: 1, reads: 1 });
      expect(h.shown.at(-1)?.s?.status).toBe(end);
    }
  });
  test('an answer already final needs no reading at all', async () => {
    const h = harness([ok('DONE')], []);
    await followSrpCheck(h.deps);
    expect(h.counts()).toMatchObject({ asks: 1, reads: 0 });
  });
  test('reads every 15 s, and gives up after the time limit with gaveUp set', async () => {
    const h = harness([ok('PENDING')], [ok('PENDING')]);
    await followSrpCheck(h.deps);
    expect(h.counts().asks).toBe(1);
    expect(h.counts().reads).toBe(SRP_POLL_LIMIT_MS / SRP_POLL_MS);
    expect(h.shown.at(-1)).toMatchObject({ gaveUp: true });
  });
  test('the first ask is tried once more after an error (two first checks at once), never more', async () => {
    const err: SrpFollow = { s: null, error: "Couldn't check SRP.", gaveUp: false };
    const h = harness([err, err, ok('PENDING')], []);
    await followSrpCheck(h.deps);
    expect(h.counts().asks).toBe(2);
    expect(h.shown.at(-1)?.error).toBe("Couldn't check SRP.");
  });
  test('a read that errors is shown and ends the polling, without asking again', async () => {
    const h = harness([ok('PENDING')], [{ s: null, error: "Couldn't reach the server.", gaveUp: false }]);
    await followSrpCheck(h.deps);
    expect(h.counts()).toMatchObject({ asks: 1, reads: 1 });
    expect(h.shown.at(-1)?.error).toBe("Couldn't reach the server.");
  });
  test('stops as soon as the section closes', async () => {
    const h = harness([ok('PENDING')], [ok('PENDING')]);
    let open = true;
    await followSrpCheck({ ...h.deps, live: () => open, wait: async () => { open = false; } });
    expect(h.counts().reads).toBe(0);
  });
});
