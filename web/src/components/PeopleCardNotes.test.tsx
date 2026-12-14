import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { PeopleListScroll } from './people/PeopleList';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const card = src('./PeopleCard.tsx');

// The owner saw no notes on a nucleus page (2026-12-14). A: + Add's second screen is the same person view as anywhere.
describe('People card: someone picked through + Add opens in the same view', () => {
  const newPanel = card.slice(card.indexOf('const newPanel = (e: Editing) => {'), card.indexOf('const panel = (e: Editing, r: PersonRow)'));
  test('a PersonView (Inspect, Edit, Activities, Notes), with the ticks as its section', () => {
    expect(newPanel).toContain('<PersonView person={person} details={detailsLoad(d)}');
    expect(newPanel).toContain('{editor(e)}');
    expect(card).toContain('{editing?.isNew && <div style={{ marginBottom: 8 }}>{newPanel(editing)}</div>}');
  });
  test("their details are read as from Home (they aren't this nucleus's yet); without them the ticks still show", () => {
    expect(card).toContain('loadDetails(e.id, e.isNew ? null : nucleusOf(e.id));');
    expect(newPanel).toContain('personBeforeDetails(e.id, e.name, null, e.homeNucleus)');
    expect(newPanel.indexOf('{editor(e)}')).toBeGreaterThan(-1);
    expect(newPanel).not.toMatch(/d\?\.status === 'ok' && \(\s*<div className="pd-section"/);
  });
  test('closing by the name asks about an unsaved note, and a person just made is read again on close (#448)', () => {
    expect(newPanel).toContain('onHeaderClick={!saving ? askClose : undefined} onNotesDirty={dirty => { notesDirty.current = dirty; }}');
    expect(card).toContain('if (editing?.made) setReloads(n => n + 1);');
  });
});

// B: while someone is open in the list, the box grows and their header goes to its top; shared with Admin → Roles.
describe('the list box while a person is open', () => {
  test('360px closed; up to 85% of the screen while someone is open (a max, so a short panel leaves no gap)', () => {
    expect(renderToStaticMarkup(<PeopleListScroll><div>x</div></PeopleListScroll>)).toContain('max-height:360px');
    const open = renderToStaticMarkup(<PeopleListScroll openKey="p1"><div data-list-open="">x</div></PeopleListScroll>);
    expect(open).toContain('max-height:85vh');
    expect(open).not.toMatch(/[^-]height:/);
  });
  test('the header goes to the top of the box, the page moves only if needed, and closing goes back to where it was', () => {
    const list = src('./people/PeopleList.tsx');
    expect(list).toContain('el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top;');
    expect(list).toContain("row.scrollIntoView?.({ block: 'nearest' });");
    expect(list).toContain('el.scrollTop = before.current;');
    // Again as the panel grows with its details, until the user scrolls the box.
    expect(list).toContain('const watch = new ResizeObserver(() => { if (el.scrollTop === set) align(); else watch.disconnect(); });');
  });
  test('the People card and Admin → Roles both mark the open row and pass who is open', () => {
    expect(card).toContain('<PeopleListScroll openKey={editing && !editing.isNew ? editing.id : null}>');
    expect(card).toContain("data-list-open={open ? '' : undefined}");
    const roles = src('./admin/RolesList.tsx');
    expect(roles).toContain('openKey={inPlace ? open.id : null}');
    expect(roles).toContain("data-list-open={inPlace && open.id === p.individual.id ? '' : undefined}");
  });
});
