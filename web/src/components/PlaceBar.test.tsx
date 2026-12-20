import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import PlaceBar from './PlaceBar';

const html = (p: Partial<React.ComponentProps<typeof PlaceBar>>) => renderToStaticMarkup(
  <PlaceBar name="Sampleton" count="2 nuclei" open={false} onToggle={() => {}} onOpenPage={() => {}} {...p} />);

describe('a cluster or locality on Home', () => {
  it('has a button for its page and one for its list', () => {
    expect(html({})).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-label="Show the nuclei in Sampleton"/);
    expect(html({})).toMatch(/<button[^>]*place-link[^>]*>Sampleton<\/button>/);
  });
  it('has no page to open where the user may not', () => {
    expect(html({ onOpenPage: null })).not.toContain('place-link');
    expect(html({ onOpenPage: null })).toContain('aria-expanded');
  });
  it('can still open its page when its list is always open', () => {
    expect(html({ onToggle: null })).not.toContain('aria-expanded');
    expect(html({ onToggle: null })).toContain('place-link');
  });
});
