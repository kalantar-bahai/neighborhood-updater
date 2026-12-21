import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';

// #542 (owner 2026-12-20): "Reusing a concept must not mean rebuilding the card." A place's People and Families cards are
// the nucleus page's own components, only reading their rows elsewhere. This fails if a second copy grows back.
const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
const mounts = (file: string, component: string, from: string) => {
  const s = src(file);
  return s.includes(`import ${component}`) && new RegExp(`import ${component}[^;]*from '${from}'`).test(s) && s.includes(`<${component} `);
};

describe('one People, Families and Activities card (#542)', () => {
  it('the place page mounts the nucleus page’s components', () => {
    expect(mounts('./detail/PeopleSectionCard.tsx', 'PeopleCard', '../PeopleCard')).toBe(true);
    expect(mounts('./PlaceView.tsx', 'PeopleCard', './PeopleCard')).toBe(true);
    expect(mounts('./detail/FamiliesCard.tsx', 'FamiliesList', '../FamiliesList')).toBe(true);
    expect(mounts('./PlaceView.tsx', 'FamiliesList', './FamiliesList')).toBe(true);
  });
  it('Activities: the same table of kinds, each opening its list; only a nucleus has estimates to edit around it', () => {
    expect(src('./detail/ActivitiesCard.tsx')).toMatch(/import \{[^}]*GroupActivitiesTable[^}]*\} from '\.\/activityRows'/);
    expect(src('./PlaceView.tsx')).toContain("import { GroupActivitiesTable } from './detail/activityRows';");
    expect(src('./PlaceView.tsx')).toContain('<GroupActivitiesTable totals={activityTotals} onOpen={onOpenActivities} />');
  });
  it('nothing else lists a place’s people or families', () => {
    const asks = (dir: string) => readdirSync(new URL(dir, import.meta.url)).filter(f => /\.tsx?$/.test(f) && !f.includes('.test.'))
      .filter(f => /kind: '(people|families)'|<PlaceList<PlaceFamily>|<PlaceList<PlacePerson>[^]*familyFirst/.test(src(`${dir}${f}`)));
    // The reader itself, and the Assembly card's picker of who may join (a choice, not the People card).
    expect([...asks('./'), ...asks('./place/'), ...asks('./people/')].sort()).toEqual(['AssemblyCard.tsx', 'usePlaceList.ts']);
  });
});
