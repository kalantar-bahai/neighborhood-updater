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
    expect(newPanel).toContain('onHeaderClick={askClose} onNotesDirty={dirty => { notesDirty.current = dirty; }}');
    expect(card).toContain('if (editing?.made) setReloads(n => n + 1);');
  });
});

// B: while someone is open in the list, the box grows and their header goes to its top; shared with Admin → Roles.
describe('the list box while a person is open', () => {
  test("while a tick saves, the open person's header keeps its shape, so nothing moves under the finger (#680, Q312)", () => {
    // Dropping onHeaderClick took off pd-header-sticky (its padding and margin): 24px less, and at the end of the list
    // the box pulled its scroll back by that much. The name just doesn't close them while saving.
    expect(card).not.toContain('onHeaderClick={!saving ? askClose : undefined}');
    expect(card.match(/onHeaderClick=\{askClose\}/g)).toHaveLength(2);
    expect(card).toMatch(/function askClose\(\) \{\n\s+if \(saving\) return;/);
  });
  test('360px closed; up to 85% of the screen while someone is open (a max, so a short panel leaves no gap)', () => {
    expect(renderToStaticMarkup(<PeopleListScroll><div>x</div></PeopleListScroll>)).toContain('max-height:360px');
    const open = renderToStaticMarkup(<PeopleListScroll openKey="p1"><div data-list-open="">x</div></PeopleListScroll>);
    expect(open).toContain('max-height:85vh');
    expect(open).not.toMatch(/[^-]height:/);
  });
  test('the header goes to the top of the box, the page moves only if needed, and closing goes back to where it was', () => {
    const list = src('./people/PeopleList.tsx');
    expect(list).toContain('el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top;');
    expect(list).toContain('el.scrollTop = before.current;');
    // The page moves only if the person's header (not the whole row) is off screen.
    expect(list).toContain("const header = row.querySelector<HTMLElement>('.pd-header') ?? row;");
    expect(list).toContain("if (h.top < 0 || h.bottom > window.innerHeight) header.scrollIntoView?.({ block: 'nearest' });");
  });
  // Review of #450: only while the panel first opens. Opening Activities or typing a note moves neither box nor page.
  test('aligning stops once their details are in, or at the first tap, key or scroll', () => {
    const list = src('./people/PeopleList.tsx');
    expect(list).toContain("const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;");
    expect(list).toContain('for (const e of events) el.addEventListener(e, stop);');
    expect(list).toContain('new ResizeObserver(() => { if (!live) return; if (el.scrollTop !== set) stop(); else align(); });');
    expect(list).toContain("settle.current = () => { if (live) { align(); stop(); } };");
    expect(list).toContain('useLayoutEffect(() => { if (openKey && openReady) settle.current?.(); }, [openKey, openReady]);');
    expect(card).toContain("openReady={Boolean(editing && details?.personId === editing.id && details.status !== 'loading')}");
    expect(src('./admin/RolesList.tsx')).toContain('openReady={Boolean(open?.ready)}');
    expect(src('./admin/RolesCard.tsx')).toContain('ready: opened_.ready');
    expect(src('./admin/useOpenPerson.tsx')).toContain('ready: Boolean(person) && loadedSeq === person?.seq');
  });
  test('the People card and Admin → Roles both mark the open row and pass who is open', () => {
    expect(card).toContain('<PeopleListScroll openKey={editing && !editing.isNew ? editing.id : null}');
    expect(card).toContain("data-list-open={open ? '' : undefined}");
    const roles = src('./admin/RolesList.tsx');
    expect(roles).toContain('openKey={inPlace ? open.id : null}');
    expect(roles).toContain("data-list-open={inPlace && open.id === p.individual.id ? '' : undefined}");
  });
});

// Review of #450: no "Add to a nucleus…" beside a Resident tick the user can use (one way to place them, not two).
describe('+ Add screen: one way to place them', () => {
  test('hidden where Resident can be ticked here; kept elsewhere (a Network, and every other screen)', () => {
    expect(card).toContain('offerAdd={!(isHome && residentEnabled(e))}');
    const view = src('./PersonView.tsx');
    expect(view).toContain('const canAdd = offerAdd && !person.nucleus && Boolean(d?.canMove) && cluster !== null;');
    expect(view).toContain('offerAdd = true');
  });
});
