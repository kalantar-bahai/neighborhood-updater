import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { KeepRoles } from './KeepRoles';

// One question for every move (coordinator 2026-12-12): the People card's move and the person menu's Move ask it the
// same way, only for the person picked, and only when they hold roles where they leave.
const html = (at: string | null, roles = ['contact', 'accompanier']) =>
  renderToStaticMarkup(<KeepRoles name="Ana Example" roles={roles} at={at} keep disabled={false} onKeep={() => {}} />);

describe('KeepRoles', () => {
  test('leaving another nucleus: their roles there, and Keep roles at it, ticked', () => {
    const h = html('Birchfield');
    expect(h).toContain('Ana Example is Contact ★ and Accompanying 🤝 at Birchfield.');
    expect(h).toContain('Keep roles at Birchfield (still working there)');
    expect(h).toMatch(/type="checkbox" checked=""/);
  });
  test("leaving this page's nucleus: here", () => {
    const h = html(null);
    expect(h).toContain('Ana Example is Contact ★ and Accompanying 🤝 here.');
    expect(h).toContain('Keep roles here (still working in this nucleus)');
  });
  test('no roles there: nothing', () => {
    expect(html('Birchfield', [])).toBe('');
  });
});
