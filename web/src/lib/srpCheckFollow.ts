import type { PersonSrpActivities } from './clusterNotebook';

// Following a person's SRP-activities check (#368). Asking (checkSrpActivities) queues a check, and cluster-notebook
// queues a failed one again, so the app asks once, when the section opens, and from then on only reads. Polling
// asking again every 15 s re-queued each failure, never showed it, and logged the worker in to SRP every 30 s.
export const SRP_POLL_MS = 15_000;
// After this, stop reading and say so: a check that takes longer is waiting on a busy or suspended worker.
export const SRP_POLL_LIMIT_MS = 3 * 60_000;
const RETRY_MS = 2_000;

export type SrpFollow = { s: PersonSrpActivities | null; error: string | null; gaveUp: boolean };

const pending = (s: PersonSrpActivities | null) => s?.status === 'PENDING' || s?.status === 'RUNNING';

export async function followSrpCheck({ ask, read, wait, now, live, show }: {
  ask: () => Promise<SrpFollow>; read: () => Promise<SrpFollow>;
  wait: (ms: number) => Promise<void>; now: () => number; live: () => boolean; show: (f: SrpFollow) => void;
}): Promise<void> {
  let state = await ask();
  // One quiet retry: two first checks at once (two tabs, a double tap) can fail one of them (cluster-notebook, 2026-12-06).
  if (state.error && live()) { await wait(RETRY_MS); if (!live()) return; state = await ask(); }
  if (!live()) return;
  show(state);
  const start = now();
  while (!state.error && pending(state.s)) {
    if (now() - start >= SRP_POLL_LIMIT_MS) { show({ ...state, gaveUp: true }); return; }
    await wait(SRP_POLL_MS);
    if (!live()) return;
    state = await read();
    if (!live()) return;
    show(state);
  }
}
