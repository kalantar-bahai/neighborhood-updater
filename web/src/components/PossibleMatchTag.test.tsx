import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PossibleMatchTag } from './PossibleMatchTag';

// #568 (coordinator 2026-12-24): grey like the Archived tag, its words and an accessible name.
describe('PossibleMatchTag', () => {
  test('says possible match in words (its name to a screen reader), and why on hover', () => {
    const html = renderToStaticMarkup(<PossibleMatchTag />);
    expect(html).toContain('>Possible match<');
    expect(html).toContain('title="Same name and role as someone SRP lists on this activity"');
  });
});
