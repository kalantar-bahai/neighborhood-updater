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
    expect(card).toContain('const typeKey = `${nucleus}|${isHome}`;');
    expect(card).toContain("const filter = chosen?.key === typeKey ? chosen.value : start?.key === startKey ? start.value : isHome ? 'resident' : 'member';");
  });
  test('with children, Resident and Member count each row by its own nucleus', () => {
    expect(card).toContain('filterPeople(rows, activeFilter, search, age, includeChildren)');
  });
  test('someone added or given a role here is shown after the re-read, even if the filters would hide them', () => {
    const finish = card.slice(card.indexOf('async function finish('), card.indexOf('function personChanged('));
    expect(finish).toContain('reveal.current = target.id;');
    expect(card).toContain("setChosen({ key: typeKey, value: 'all' }); setAge('all');");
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
