import { describe, it, expect } from 'vitest';
import { createSaveGate, isSearchPending } from './saveGate';

describe('createSaveGate', () => {
  it('rejects a second acquire in the same tick until released', () => {
    const gate = createSaveGate();
    expect(gate.tryAcquire()).toBe(true);
    expect(gate.tryAcquire()).toBe(false);
    gate.release();
    expect(gate.tryAcquire()).toBe(true);
  });
});

describe('isSearchPending', () => {
  it('is false for an empty input', () => {
    expect(isSearchPending('   ', null)).toBe(false);
  });
  it('is true until the search for the current text has settled', () => {
    expect(isSearchPending('ann', null)).toBe(true);
    expect(isSearchPending('ann', 'an')).toBe(true);
    expect(isSearchPending('ann', 'ann')).toBe(false);
  });
  it('ignores surrounding whitespace', () => {
    expect(isSearchPending(' ann ', 'ann')).toBe(false);
  });
});
