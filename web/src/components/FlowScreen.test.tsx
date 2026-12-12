import { describe, expect, test, vi } from 'vitest';
import { leaveGuard } from './FlowScreen';

// Coordinator 2026-12-12 (after #402): leaving a guided change asks only once something has been entered or chosen,
// as Modal's dirty does.
describe('leaveGuard', () => {
  test('nothing entered: leaves without asking', () => {
    const ask = vi.fn(() => false);
    expect(leaveGuard(false, ask)()).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });
  test('something entered: asks, and stays unless the answer is yes', () => {
    expect(leaveGuard(true, () => false)()).toBe(true);
    expect(leaveGuard(true, () => true)()).toBe(false);
  });
});
