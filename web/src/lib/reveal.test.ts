import { describe, expect, it, vi } from 'vitest';
import { revealOnOpen } from './reveal';

describe('revealOnOpen', () => {
  it('scrolls the element into view only as far as needed', () => {
    const scrollIntoView = vi.fn();
    revealOnOpen({ scrollIntoView } as unknown as HTMLElement);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('ignores the null React passes when the element goes away', () => {
    expect(() => revealOnOpen(null)).not.toThrow();
  });

  it('is one stable function, so React calls it once when the confirm opens, not on every render', async () => {
    expect((await import('./reveal')).revealOnOpen).toBe(revealOnOpen);
  });
});
