import { describe, expect, test, vi } from 'vitest';
import { activityKey, SaveQueue, type SaveView } from './autosave';

// A send that settles only when the test says so.
function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  const send = vi.fn(() => promise);
  return { send, resolve, reject };
}

const flush = () => new Promise(r => setTimeout(r, 0));

function setup() {
  const views: SaveView[] = [];
  const queue = new SaveQueue(v => views.push(v));
  return { queue, last: () => views[views.length - 1] };
}

describe('serialized saves', () => {
  test('a second save of a field waits for the first', async () => {
    const { queue } = setup();
    const yes = deferred(), no = deferred();
    queue.submit({ key: 'presence', label: 'Social Action', value: 'Yes', send: yes.send });
    queue.submit({ key: 'presence', label: 'Social Action', value: 'No', send: no.send });
    await flush();
    expect(yes.send).toHaveBeenCalledTimes(1);
    expect(no.send).not.toHaveBeenCalled();
    yes.resolve();
    await flush();
    expect(no.send).toHaveBeenCalledTimes(1);
  });

  test('different fields do not wait for each other; a shared lane does', async () => {
    const { queue } = setup();
    const a = deferred(), b = deferred(), c = deferred(), d = deferred();
    queue.submit({ key: 'a', label: 'A', value: '1', send: a.send });
    queue.submit({ key: 'b', label: 'B', value: '1', send: b.send });
    queue.submit({ key: 'c', lane: 'activities', label: 'C', value: '1', send: c.send });
    queue.submit({ key: 'd', lane: 'activities', label: 'D', value: '1', send: d.send });
    await flush();
    expect(a.send).toHaveBeenCalled();
    expect(b.send).toHaveBeenCalled();
    expect(c.send).toHaveBeenCalled();
    expect(d.send).not.toHaveBeenCalled();
  });

  test('a new value is compared with the last value sent, so going back is sent', () => {
    const { queue } = setup();
    expect(queue.needsSend('makeup', 'A', 'A')).toBe(false);
    queue.submit({ key: 'makeup', label: 'Makeup', value: 'B', send: deferred().send });
    expect(queue.needsSend('makeup', 'A', 'A')).toBe(true);
    expect(queue.needsSend('makeup', 'B', 'A')).toBe(false);
    expect(queue.latest('makeup', 'A')).toBe('B');
  });

  test('saving stays on until every save has ended', async () => {
    const { queue, last } = setup();
    const a = deferred(), b = deferred();
    queue.submit({ key: 'a', label: 'A', value: '1', send: a.send });
    queue.submit({ key: 'b', label: 'B', value: '1', send: b.send });
    expect(last()).toEqual({ msg: 'Saving…', type: 'idle', canRetry: false });
    await flush();
    a.resolve();
    await flush();
    expect(last().msg).toBe('Saving…');
    expect(queue.saving()).toBe(true);
    b.resolve();
    await flush();
    expect(last()).toEqual({ msg: 'Saved', type: 'success', canRetry: false });
    expect(queue.saving()).toBe(false);
  });
});

describe('failures', () => {
  async function fail(queue: SaveQueue, key: string, value = 'x', send = vi.fn(() => Promise.reject(new Error('offline')))) {
    queue.submit({ key, label: key.toUpperCase(), value, send });
    await flush();
    return send;
  }

  test("another field's success leaves the error and Retry", async () => {
    const { queue, last } = setup();
    await fail(queue, 'a');
    queue.submit({ key: 'b', label: 'B', value: '1', send: () => Promise.resolve() });
    expect(last()).toMatchObject({ msg: 'Failed to save A: offline', canRetry: true });
    await flush();
    expect(last()).toEqual({ msg: 'Failed to save A: offline', type: 'error', canRetry: true });
  });

  test("a success clears only that field's failure", async () => {
    const { queue, last } = setup();
    await fail(queue, 'a');
    await fail(queue, 'b');
    expect(last().msg).toBe('Failed to save B: offline');
    queue.submit({ key: 'b', label: 'B', value: 'y', send: () => Promise.resolve() });
    await flush();
    expect(last()).toMatchObject({ msg: 'Failed to save A: offline', canRetry: true });
    queue.submit({ key: 'a', label: 'A', value: 'y', send: () => Promise.resolve() });
    await flush();
    expect(last()).toMatchObject({ msg: 'Saved', canRetry: false });
  });

  test('Retry resends every failed field, once', async () => {
    const { queue, last } = setup();
    const a = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const b = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    await fail(queue, 'a', '1', a);
    await fail(queue, 'b', '2', b);
    queue.retry();
    queue.retry();
    expect(last()).toMatchObject({ msg: 'Saving…', canRetry: false });
    await flush();
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(2);
    expect(last()).toMatchObject({ msg: 'Saved', canRetry: false });
  });

  test('a failed field can be resent, with the same value or the earlier one', async () => {
    const { queue } = setup();
    await fail(queue, 'a', 'B');
    expect(queue.needsSend('a', 'B', 'A')).toBe(true);
    // The server may or may not have taken B, so going back to A is sent too.
    expect(queue.needsSend('a', 'A', 'A')).toBe(true);
  });

  test('a failure overtaken by a newer value of the same field is not kept', async () => {
    const { queue, last } = setup();
    const b = deferred(), a = deferred();
    queue.submit({ key: 'f', label: 'F', value: 'B', send: b.send });
    queue.submit({ key: 'f', label: 'F', value: 'A', send: a.send });
    await flush();
    b.reject(new Error('offline'));
    await flush();
    expect(a.send).toHaveBeenCalled();
    expect(last()).toMatchObject({ msg: 'Saving…', canRetry: false });
    a.resolve();
    await flush();
    expect(last()).toMatchObject({ msg: 'Saved', canRetry: false });
    expect(queue.needsSend('f', 'A', 'A')).toBe(false);
  });

  test('a refused save that the page reverts shows its error, has no Retry, and can be sent again', async () => {
    const { queue, last } = setup();
    const onError = vi.fn();
    queue.submit({ key: 'name', label: 'Nucleus', value: 'New', retryable: false, onError, send: () => Promise.reject(new Error('taken')) });
    await flush();
    expect(onError).toHaveBeenCalledWith({ latest: true, confirmed: undefined });
    expect(last()).toEqual({ msg: 'Failed to save Nucleus: taken', type: 'error', canRetry: false });
    expect(queue.needsSend('name', 'New', 'Old')).toBe(true);
    expect(queue.latest('name', 'Old')).toBe('Old');
  });

  test('a refused save keeps Retry for other fields', async () => {
    const { queue, last } = setup();
    await fail(queue, 'a');
    queue.submit({ key: 'name', label: 'Nucleus', value: 'New', retryable: false, send: () => Promise.reject(new Error('taken')) });
    await flush();
    expect(last()).toMatchObject({ msg: 'Failed to save Nucleus: taken', canRetry: true });
  });
});

describe('reload after a save', () => {
  test('waits for the newest value of the field, even if only the earlier one asked', async () => {
    const { queue } = setup();
    const reload = vi.fn();
    const first = deferred(), second = deferred();
    queue.submit({ key: 'type', label: 'Type', value: 'Network', reload, send: first.send });
    queue.submit({ key: 'type', label: 'Type', value: 'Population', send: second.send });
    await flush();
    first.resolve();
    await flush();
    expect(reload).not.toHaveBeenCalled();
    second.resolve();
    await flush();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test('a failure holds the reload until Retry succeeds', async () => {
    const { queue } = setup();
    const reload = vi.fn();
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    queue.submit({ key: 'loc', label: 'Location', value: 'X', reload, send });
    await flush();
    expect(reload).not.toHaveBeenCalled();
    queue.retry();
    await flush();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('merging an activity reply', () => {
  const NUMBER = activityKey('ccs', 'act');
  const PART = activityKey('ccs', 'part');
  const empty = { act: '', part: '', fof: '', isOverridden: false };
  const form = (ccs: Partial<typeof empty>) => ({ ccs: { ...empty, ...ccs }, jygs: empty, scs: empty, devotionals: empty });

  // Sends `key`, lets `meanwhile` happen, then returns the reply's stamp.
  async function replyAfter(queue: SaveQueue, key: string, meanwhile: () => void) {
    const reply = deferred();
    let stamp = 0;
    queue.submit({ key, lane: 'activities', label: key, value: '3', send: reply.send, onSuccess: (_r, info) => { stamp = info.stamp; } });
    await flush();
    meanwhile();
    reply.resolve();
    await flush();
    return stamp;
  }

  test('a cell typed in after the request was sent keeps the typed value and is still sent', async () => {
    const { queue } = setup();
    queue.edited(NUMBER);
    const stamp = await replyAfter(queue, NUMBER, () => queue.edited(PART));
    const ccs = queue.takeActivities(form({ act: '3', part: '', isOverridden: true }), stamp)(form({ act: '3', part: '12' })).ccs;
    expect(ccs).toEqual({ act: '3', part: '12', fof: '', isOverridden: true });
    expect(queue.needsSend(PART, '12', '')).toBe(true);
  });

  test("the server's waiting flag comes across with isOverridden (#563)", async () => {
    const { queue } = setup();
    queue.edited(PART);
    const stamp = await replyAfter(queue, PART, () => {});
    const ccs = queue.takeActivities({ ...form({ act: '3' }), ccs: { ...form({ act: '3' }).ccs, waiting: true } }, stamp)(form({ act: '2' })).ccs;
    expect(ccs.waiting).toBe(true);
    expect(ccs.act).toBe('3');
  });

  test('untouched cells take the server values, which become the baseline', async () => {
    const { queue } = setup();
    queue.edited(NUMBER);
    const stamp = await replyAfter(queue, NUMBER, () => {});
    const ccs = queue.takeActivities(form({ act: '3', fof: '2' }), stamp)(form({ act: '3' })).ccs;
    expect(ccs.fof).toBe('2');
    expect(queue.needsSend(activityKey('ccs', 'fof'), '2', '')).toBe(false);
  });

  test('a cell with a save still queued, or a failed one, is left alone', async () => {
    const { queue } = setup();
    queue.submit({ key: PART, label: 'P', value: '9', send: () => Promise.reject(new Error('offline')) });
    const queued = deferred();
    const FOF = activityKey('ccs', 'fof');
    const reply = deferred();
    let held: (k: string) => boolean = () => false;
    queue.submit({ key: NUMBER, lane: 'activities', label: 'N', value: '3', send: reply.send, onSuccess: (_r, { stamp }) => { held = k => queue.held(k, stamp); } });
    queue.submit({ key: FOF, lane: 'activities', label: 'F', value: '1', send: queued.send });
    await flush();
    reply.resolve();
    await flush();
    expect(held(PART)).toBe(true);
    expect(held(FOF)).toBe(true);
    expect(held(NUMBER)).toBe(false);
  });

  test('typing left unsent (invalid) is kept; typing put back as it was is not', async () => {
    const { queue } = setup();
    queue.edited(PART);
    queue.edited(activityKey('ccs', 'fof'));
    queue.unchanged(activityKey('ccs', 'fof'));
    const stamp = await replyAfter(queue, NUMBER, () => {});
    expect(queue.held(PART, stamp)).toBe(true);
    expect(queue.held(activityKey('ccs', 'fof'), stamp)).toBe(false);
  });

  test('Retry does not let its reply overwrite newer typing', async () => {
    const { queue } = setup();
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    let held: (k: string) => boolean = () => false;
    queue.edited(NUMBER);
    queue.submit({ key: NUMBER, label: 'N', value: '3', send, onSuccess: (_r, { stamp }) => { held = k => queue.held(k, stamp); } });
    await flush();
    queue.edited(NUMBER);
    queue.retry();
    await flush();
    expect(held(NUMBER)).toBe(true);
  });
});
