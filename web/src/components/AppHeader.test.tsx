import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import AppHeader, { HeaderProvider, headerButtons } from './AppHeader';

// Owner via coordinator 2026-12-12: one header on every page, the nucleus's blue bar, the same parts in the same places,
// buttons in one order (Home, Admin, My account, Sign out), the page's own left out, Admin for Administrators and CSOs.
describe('headerButtons', () => {
  test('one order; the page\'s own left out; Admin only for those who see it on Home', () => {
    expect(headerButtons('other', true)).toEqual(['Home', 'Admin', 'My account', 'Sign out']);
    expect(headerButtons('other', false)).toEqual(['Home', 'My account', 'Sign out']);
    expect(headerButtons('home', true)).toEqual(['Admin', 'My account', 'Sign out']);
    expect(headerButtons('admin', true)).toEqual(['Home', 'My account', 'Sign out']);
    expect(headerButtons('account', true)).toEqual(['Home', 'Admin', 'Sign out']);
  });
});

describe('AppHeader', () => {
  test('the bar: Back, the title and its lines, then the buttons in order', () => {
    const html = renderToStaticMarkup(
      <HeaderProvider isAdmin><AppHeader title="Maple Court" onBack={() => {}}><div className="meta">NC-1 · Test</div></AppHeader></HeaderProvider>);
    expect(html).toContain('class="app-header"');
    expect(html).toContain('class="page-header"');
    const order = ['← Back', '<h1>Maple Court</h1>', 'NC-1 · Test', '>Home<', '>Admin<', '>My account<', '>Sign out<'].map(s => html.indexOf(s));
    expect(order.every(i => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  test('Admin from the provider, so every page asks the same check', () => {
    expect(renderToStaticMarkup(<AppHeader title="X" />)).not.toContain('>Admin<');
    expect(renderToStaticMarkup(<HeaderProvider isAdmin><AppHeader title="X" /></HeaderProvider>)).toContain('>Admin<');
  });
  test('every page with a header uses it, and none draws its own bar', () => {
    for (const file of ['./Picker.tsx', './DetailView.tsx', './ActivityView.tsx', './SpaceView.tsx', './ActivityListView.tsx', './ActivityUi.tsx',
      './admin/AdminClient.tsx', './admin/MergeClient.tsx', './admin/ActivityLinksCard.tsx', '../app/account/[[...account]]/page.tsx']) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(src, file).toContain('<AppHeader');
      expect(src, file).not.toMatch(/className="page-header"|<PageHeader|picker-title/);
    }
  });
});
