import { describe, expect, test, vi } from 'vitest';
vi.mock('@kalantar-bahai/activity-ui', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('@kalantar-bahai/activity-ui')),
  Modal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  closeGuard: (c: () => void) => c,
}));
import { renderToStaticMarkup } from 'react-dom/server';
import { HowKnown, askHowKnown, once } from './HowKnown';

// The owner's try-out (2026-12-13): after Add person's Save, "How do you know Ben?" as a popup.
describe('HowKnown', () => {
  test('the title by first name, one box, Save and Skip, and nothing else', () => {
    const h = renderToStaticMarkup(<HowKnown firstName="Ben" individualId="p1" onDone={() => {}} />);
    expect(h).toContain('How do you know Ben?');
    expect(h).toContain('<textarea');
    expect(h.match(/<button/g)?.length).toBe(2);
    expect(h).toContain('>Save<');
    expect(h).toContain('>Skip<');
  });
  // The owner chose the popup (Q197): asked after every Save that makes a person, unless they may have no notes.
  test('asked unless they may have no notes', () => {
    expect(askHowKnown(true)).toBe(true);
    expect(askHowKnown(undefined)).toBe(true);
    expect(askHowKnown(false)).toBe(false);
  });
  test('onMade runs exactly once, whichever way out (Save, Skip, Escape, a tap outside) and however often', () => {
    const onMade = vi.fn();
    const finish = once(onMade);
    finish(); finish(); finish(); finish();
    expect(onMade).toHaveBeenCalledTimes(1);
  });
});
