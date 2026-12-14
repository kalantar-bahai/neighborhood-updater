import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { IconButton, PersonIconRow } from './RowIcons';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const card = src('./NotInSrpCard.tsx');

// Owner 2026-12-14: People not in SRP as a compact list, with search and icons, and everyone in it.
describe('People not in SRP', () => {
  test('the shared list parts, and the same rows and icons as Roles (same code)', () => {
    for (const part of ['<PeopleListBar', '<PeopleListScroll openKey={openId} openReady={opened.ready}>', '<PeopleListCount', '<PersonIconRow', '<IconButton', 'useOpenPerson(cluster']) expect(card, part).toContain(part);
    const roles = src('./RolesCard.tsx');
    for (const part of ['<PersonIconRow', '<IconButton', 'useOpenPerson(cluster']) expect(roles, part).toContain(part);
  });
  test('everyone, searched and sorted (no cap); By name or Newest first', () => {
    expect(card).toContain('findPeople(people, search, sort)');
    expect(card).not.toMatch(/SHOWN|slice\(0,/);
    expect(card).toContain("const SORTS = [{ key: 'name', label: 'By name' }, { key: 'newest', label: 'Newest first' }];");
  });
  test('Archive and Delete always in place; Delete off with the reason as its tooltip, and the reason in the opened person', () => {
    expect(card.indexOf('label={`Archive ${name}`}')).toBeLessThan(card.indexOf('label={`Delete ${name}`}'));
    expect(card).toContain("tip={p.deleteRefusal ? deleteRefusalText(p.deleteRefusal) : 'Delete'}");
    expect(card).toContain('{p.deleteRefusal && <div style={{ fontSize: 13, color: \'#718096\' }}>{deleteRefusalText(p.deleteRefusal)}</div>}');
    expect(card).toContain('opened.panel(about(p))');
  });
  test('the confirm steps are kept: Delete asks inline, Archive uses ArchiveConfirm', () => {
    expect(card).toContain('deletePersonConfirm(name)');
    expect(card).toContain('<ArchiveConfirm individualId={id}');
  });
  test('closed at first', () => expect(card).toMatch(/const \[open, setOpen\] = useState\(false\);/));
});

describe('the shared row and icon', () => {
  test('an icon that is off says why on hover, and is named for a screen reader', () => {
    const h = renderToStaticMarkup(<IconButton icon={<svg />} label="Delete Ana Example" tip="Can't delete: SRP has this person." enabled={false} onClick={() => {}} />);
    expect(h).toContain('disabled=""');
    expect(h).toContain('aria-label="Delete Ana Example"');
    expect(h).toContain('title="Can&#x27;t delete: SRP has this person."');
  });
  test('a row: the name (which opens them), the grey place after it, then the icons', () => {
    const h = renderToStaticMarkup(<PersonIconRow name="Ana Example" after="Maple Court" icons={<button>X</button>} onOpen={() => {}} />);
    expect(h.indexOf('Ana Example')).toBeLessThan(h.indexOf('Maple Court'));
    expect(h.indexOf('Maple Court')).toBeLessThan(h.indexOf('>X<'));
  });
});
