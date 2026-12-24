import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createSearchSchedule } from '@kalantar-bahai/activity-ui';
import { isSearchPending } from './saveGate';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

// A search box as the name lists use it: suggestions arrive from the search, Enter adds the first one.
function searchBox() {
  const schedule = createSearchSchedule(250);
  const replies: (() => void)[] = [];
  let input = '';
  let settled: string | null = null;
  let suggestions: string[] = [];
  let cleanup: (() => void) | undefined;
  return {
    type(value: string) {
      cleanup?.();
      input = value;
      suggestions = [];
      settled = null;
      cleanup = schedule(value, (query, isLatest) => {
        replies.push(() => { if (isLatest()) { suggestions = [`${query} Example`]; settled = query; } });
      });
    },
    sent: () => replies.length,
    reply: (n: number) => replies[n](),
    enter: () => (isSearchPending(input, settled) ? null : suggestions[0] ?? null),
  };
}

describe('createSearchSchedule', () => {
  test('waits for the typing to stop, then searches once for the trimmed text', () => {
    const box = searchBox();
    box.type('An');
    vi.advanceTimersByTime(100);
    box.type(' Ann ');
    vi.advanceTimersByTime(250);
    expect(box.sent()).toBe(1);
    box.reply(0);
    expect(box.enter()).toBe('Ann Example');
  });

  test('Enter on an emptied box adds nobody when the reply comes late', () => {
    const box = searchBox();
    box.type('Ann');
    vi.advanceTimersByTime(250);
    box.type('');
    box.reply(0);
    expect(box.enter()).toBeNull();
  });

  test('a late reply for earlier text is dropped', () => {
    const box = searchBox();
    box.type('Ann');
    vi.advanceTimersByTime(250);
    box.type('Ben');
    vi.advanceTimersByTime(250);
    box.reply(1);
    box.reply(0);
    expect(box.enter()).toBe('Ben Example');
  });
});
