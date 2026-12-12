import { describe, expect, test, vi } from 'vitest';
import { escapeKeyDown } from './Modal';

// React events bubble through portals, so a dialog opened inside another (Full list inside the person popup, #367)
// gets the outer one's onKeyDown too. Escape must close only the top dialog.
type Key = { key: string; stopPropagation: () => void };
function bubble(key: string, handlers: ((e: Key) => void)[]) {
  let stopped = false;
  const e: Key = { key, stopPropagation: () => { stopped = true; } };
  for (const h of handlers) { h(e); if (stopped) break; }
}

describe("Modal's Escape", () => {
  test('Escape in an inner dialog (Full list) closes it and leaves the outer one (the person popup) open', () => {
    const closeFullList = vi.fn(); const closePopup = vi.fn();
    bubble('Escape', [escapeKeyDown(closeFullList), escapeKeyDown(closePopup)]);
    expect(closeFullList).toHaveBeenCalledTimes(1);
    expect(closePopup).not.toHaveBeenCalled();
  });
  test('other keys pass through untouched', () => {
    const closeFullList = vi.fn(); const closePopup = vi.fn(); const outer = vi.fn();
    bubble('Enter', [escapeKeyDown(closeFullList), escapeKeyDown(closePopup), outer]);
    expect(closeFullList).not.toHaveBeenCalled();
    expect(closePopup).not.toHaveBeenCalled();
    expect(outer).toHaveBeenCalledTimes(1);
  });
});
