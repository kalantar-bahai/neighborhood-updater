import { describe, expect, test, vi } from 'vitest';
import { closeGuard, onEscapeKey, pushEscape } from './Modal';

// Every open dialog joins a stack, and Escape closes only the top one, wherever the focus is (coordinator 2026-12-12:
// a dialog opened by tapping a label, or one left after closing the dialog above it, must still close with Escape).
describe("Modal's Escape", () => {
  const key = (k = 'Escape') => {
    const e = { key: k, stopped: false, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.stopped = true; } };
    return e;
  };
  test('closes only the top dialog (Full list over the person popup), then the next one on the next Escape', () => {
    const closePopup = vi.fn(); const closeFullList = vi.fn();
    const offPopup = pushEscape(closePopup); const offFull = pushEscape(closeFullList);
    onEscapeKey(key());
    expect(closeFullList).toHaveBeenCalledTimes(1);
    expect(closePopup).not.toHaveBeenCalled();
    offFull();
    onEscapeKey(key());
    expect(closePopup).toHaveBeenCalledTimes(1);
    offPopup();
  });
  test('other keys, and Escape with no dialog open, do nothing', () => {
    const close = vi.fn(); const off = pushEscape(close);
    const enter = key('Enter'); onEscapeKey(enter);
    expect(close).not.toHaveBeenCalled(); expect(enter.stopped).toBe(false);
    off();
    const esc = key(); onEscapeKey(esc);
    expect(esc.stopped).toBe(false);
  });
  test('a handled Escape goes no further (a full-screen map or popover under the dialog stays)', () => {
    const off = pushEscape(() => {});
    const esc = key(); onEscapeKey(esc);
    expect(esc.stopped).toBe(true);
    off();
  });
});

// Escape and a backdrop click on a dialog with unsaved changes ask first, as Edit details does (coordinator 2026-12-12).
describe('closeGuard', () => {
  test('closes at once with nothing unsaved, and never asks', () => {
    const close = vi.fn(); const ask = vi.fn(() => false);
    closeGuard(close, false, ask)();
    expect(close).toHaveBeenCalledTimes(1);
    expect(ask).not.toHaveBeenCalled();
  });
  test('with unsaved changes, asks; closes only when the answer is yes', () => {
    const close = vi.fn();
    closeGuard(close, true, () => false)();
    expect(close).not.toHaveBeenCalled();
    closeGuard(close, true, () => true)();
    expect(close).toHaveBeenCalledTimes(1);
  });
  test('asks in plain words', () => {
    const ask = vi.fn(() => true);
    closeGuard(() => {}, true, ask)();
    expect(ask).toHaveBeenCalledWith('Discard your changes?');
  });
});
