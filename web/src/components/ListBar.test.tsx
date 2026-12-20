import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ListBar from './ListBar';

type Props = React.ComponentProps<typeof ListBar>;
const props = (p: Partial<Props>): Props => ({ name: 'Sampleton', nuclei: 'in Sampleton', look: 'place', open: false, onToggle: () => {}, onOpenPage: () => {}, ...p });
const html = (p: Partial<Props>) => renderToStaticMarkup(<ListBar {...props(p)} />);

describe.each(['place', 'nucleus'] as const)('a bar over a list, for a %s', look => {
  // What a tap on the bar, and one on the arrow, do.
  function taps(p: Partial<Props>) {
    const onToggle = vi.fn(), onOpenPage = vi.fn(), stopPropagation = vi.fn();
    const bar = ListBar(props({ look, onToggle, onOpenPage, ...p })).props;
    const arrow = bar.children[0].props.children[0];
    return { bar: bar.onClick, arrow: () => arrow.props.onClick({ stopPropagation }), onToggle, onOpenPage, stopPropagation };
  }
  it('opens the page, the arrow its list', () => {
    const t = taps({});
    t.bar();
    expect([t.onOpenPage.mock.calls.length, t.onToggle.mock.calls.length]).toEqual([1, 0]);
    t.arrow();
    expect([t.onOpenPage.mock.calls.length, t.onToggle.mock.calls.length]).toEqual([1, 1]);
    expect(t.stopPropagation).toHaveBeenCalled();
  });
  it('opens and closes the list all over where there is no page to open', () => {
    const t = taps({ onOpenPage: null });
    t.bar(); t.arrow();
    expect(t.onToggle).toHaveBeenCalledTimes(2);
    expect(html({ look, onOpenPage: null })).not.toContain('bar-link');
  });
  it('has a 44px arrow and a button for the page, both named', () => {
    expect(html({ look })).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-label="Show the nuclei in Sampleton"[^>]*width:44px;height:44px/);
    expect(html({ look })).toMatch(/<button[^>]*bar-link[^>]*>Sampleton<\/button>/);
  });
  it('can still open its page when its list is always open', () => {
    expect(html({ look, onToggle: null })).not.toContain('aria-expanded');
    expect(html({ look, onToggle: null })).toContain('bar-link');
  });
});
