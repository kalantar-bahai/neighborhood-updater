import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { PeopleListBar, PeopleListCount, PeopleListRow, PeopleListScroll } from './PeopleList';

// The People card's list, in parts both it and Admin → Roles use (owner, 2026-12-12: "same basic pattern/structure.
// Reuse code"): the filter bar on top, the rows, the count at the bottom.
describe('PeopleList parts', () => {
  test('the bar: each filter, then the name search, then any action', () => {
    const h = renderToStaticMarkup(
      <PeopleListBar filters={[{ label: 'Filter by role', value: 'all', options: [{ key: 'all', label: 'All' }, { key: 'contact', label: 'Contact' }], onChange: () => {} }]}
        search="" onSearch={() => {}} action={<button>+ Add</button>} />);
    const order = ['aria-label="Filter by role"', 'aria-label="Search names"', '>+ Add<'].map(s => h.indexOf(s));
    expect(order.every(i => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  test('a row: the name with its dot, then what follows it; a tap picks it', () => {
    const h = renderToStaticMarkup(<PeopleListRow name="Ada Example" inSrp onPick={() => {}} marks={<span>Contact</span>} />);
    expect(h).toContain('Ada Example');
    expect(h).toContain('Contact');
    expect(h).toContain('role="button"');
  });
  test('the scrolling list and the count under it', () => {
    expect(renderToStaticMarkup(<PeopleListScroll><div>x</div></PeopleListScroll>)).toContain('overflow-y:auto');
    expect(renderToStaticMarkup(<PeopleListCount>12 of 40 people</PeopleListCount>)).toContain('12 of 40 people');
  });
  test('the People card and Admin Roles both use them (Admin Roles draws its own rows, with their icons)', () => {
    const parts = { '../PeopleCard.tsx': ['<PeopleListBar', '<PeopleListRow', '<PeopleListCount', '<PeopleListScroll'], '../admin/RolesList.tsx': ['<PeopleListBar', '<PeopleListCount', '<PeopleListScroll'] };
    for (const [file, want] of Object.entries(parts)) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8');
      for (const part of want) expect(src, `${file} ${part}`).toContain(part);
    }
  });
});
