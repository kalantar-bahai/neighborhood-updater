import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MoreWithoutFilters } from './people/PeopleList';

const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const card = src('./PeopleCard.tsx');

// Owner 2026-12-14: the People card starts on Resident or Member by type (the rules are tested in lib/people.test.ts).
describe('People card: the starting filter', () => {
  test('decided once per nucleus, type and children choice, when the people first load; re-reads keep it', () => {
    expect(card).toContain('setStart(s => (s?.key === startKey ? s : { key: startKey, value: defaultPeopleFilter(data.people, isHome, includeChildren) }));');
    expect(card).toContain('const startKey = `${typeKey}|${includeChildren}`;');
  });
  test("the user's choice is kept by the page, as the card remounts when children are switched (#189)", () => {
    const page = src('./DetailView.tsx');
    expect(page).toContain('const [peopleFilter, setPeopleFilter] = useState<ChosenFilter | null>(null);');
    expect(page).toContain('chosenFilter={peopleFilter} onChooseFilter={setPeopleFilter}');
    expect(src('./detail/PeopleSectionCard.tsx')).toContain('chosenFilter={chosenFilter} onChooseFilter={onChooseFilter}');
  });
  test("the user's choice holds on this nucleus and type, with children on or off; another nucleus starts again", () => {
    expect(card).toContain("const typeKey = nuc ? `${nucleus}|${isHome}` : '';");
    // On a place's page (#542) the card keeps the choice itself: there is no type to start from.
    expect(card).toContain("const filter = !nuc ? placeFilter : chosen?.key === typeKey ? chosen.value : start?.key === startKey ? start.value : isHome ? 'resident' : 'member';");
  });
  test('with children, Resident and Member count each row by its own nucleus', () => {
    expect(card).toContain('filterPeople(rows, activeFilter, search, age, includeChildren)');
  });
  // Review of #446: only someone picked through + Add; an edit to someone in the list keeps the filters.
  test('someone picked through + Add is shown after their save, even if the filters would hide them', () => {
    const finish = card.slice(card.indexOf('async function finish('), card.indexOf('function personChanged('));
    expect(finish).toContain('reveal.current = target.viaAdd ? target.id : null;');
    expect(card).toContain("if (r && hiddenByFilters(r, f, a, includeChildren)) {");
    expect(card).toContain("setChosen({ key: typeKey, value: 'all' }); setAge('all');");
    // + Add marks them; a person opened from the list (fromRow) is never marked.
    expect(card).toContain('unhideFirst: existing.hidden, viaAdd: existing.hidden }');
    expect(card).toContain('unhideFirst: false, household: (p.household ?? null) as Household | null, viaAdd: true, made: p.made };');
    expect(card.slice(card.indexOf('const fromRow = '), card.indexOf('const fromRow = ') + 400)).not.toContain('viaAdd');
  });
  test('a failed or partial save, or a failed read, leaves nothing to reveal later', () => {
    const finish = card.slice(card.indexOf('async function finish('), card.indexOf('function personChanged('));
    expect(finish).toMatch(/catch \(e: unknown\) \{\n      reveal\.current = null;/);
    expect(card).toContain('.catch((e: unknown) => { reveal.current = null;');
  });
});

describe('"N more match without the filters", one piece for the People card and Admin → Roles', () => {
  test('the words and Clear filters', () => {
    expect(renderToStaticMarkup(<MoreWithoutFilters count={1} onClear={() => {}} />)).toContain('1 more matches without the filters.');
    const h = renderToStaticMarkup(<MoreWithoutFilters count={3} onClear={() => {}} />);
    expect(h).toContain('3 more match without the filters.');
    expect(h).toContain('>Clear filters</button>');
  });
  test('both use it; Clear on the People card sets All and All ages', () => {
    expect(card).toContain("<MoreWithoutFilters count={more} onClear={() => { setFilter('all'); setAge('all'); }} />");
    expect(src('./admin/RolesList.tsx')).toContain('<MoreWithoutFilters count={hiddenByFilters}');
  });
});
