import { describe, expect, it } from 'vitest';
import { activityRow, familyRow, filterArgs, listParams, listQuery, personRow, readShown, type PlaceActivityAnswer, type PlaceFamilyAnswer, type PlacePersonAnswer } from './placeLists';

const name = (id: string, firstName: string, familyName: string) => ({ id, firstName, familyName, middleNames: null, nickname: null });
const ALL = { side: 'EVERYONE', registered: 'ALL' } as const;

describe("what a place's list is asked for", () => {
  it('survives the trip through the address', () => {
    const q = { kind: 'people', side: 'NOT_IN_NUCLEUS', registered: 'REGISTERED', search: 'ana & bo', sort: 'FIRST_NAME', finished: false, filter: 'devotional-host', age: 'YOUTH' } as const;
    expect(listParams(new URLSearchParams(`${listQuery('p1', q)}&offset=50`))).toEqual({ ...q, id: 'p1', offset: 50, type: null });
  });
  it('takes nothing it does not know', () => {
    const read = (s: string) => listParams(new URLSearchParams(s));
    expect(read('id=p1&kind=other')).toBeNull();
    expect(read('kind=people')).toBeNull();
    expect(read('id=p1&kind=people&side=x&registered=x&sort=x&offset=-3'))
      .toEqual({ id: 'p1', kind: 'people', ...ALL, search: '', sort: 'FAMILY_NAME', finished: false, filter: 'all', age: 'all', type: null, offset: 0 });
    expect(read('id=p1&kind=people&age=ELDER')?.age).toBe('all');
    expect(read('id=p1&kind=families&sort=FIRST_NAME')?.sort).toBe('NAME');
  });
});

// After a change in the person popup (#514), so someone who had gone down three pages isn't put back on the first.
describe('reading again as many as were shown', () => {
  const pages = (total: number, size = 2) => {
    const asked: number[] = [];
    const read = async (offset: number) => { asked.push(offset); return { total, rows: Array.from({ length: Math.max(0, Math.min(size, total - offset)) }, (_, i) => ({ id: `r${offset + i}` })) }; };
    return { asked, read };
  };
  it('reads on until that many are in', async () => {
    const p = pages(9);
    expect((await readShown(p.read, 5)).rows.map(r => r.id)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'r5']);
    expect(p.asked).toEqual([0, 2, 4]);
  });
  it('is one page for a list not read yet, and stops at the end of a list that got shorter', async () => {
    const one = pages(9), short = pages(3), none = pages(0);
    expect((await readShown(one.read, 0)).rows).toHaveLength(2);
    expect(await readShown(short.read, 6)).toEqual({ total: 3, rows: [{ id: 'r0' }, { id: 'r1' }, { id: 'r2' }] });
    expect(await readShown(none.read, 4)).toEqual({ total: 0, rows: [] });
    expect([one.asked, short.asked, none.asked]).toEqual([[0], [0, 2], [0]]);
  });
  it('has nobody twice, and ends if a page brings nothing new', async () => {
    const same = async () => ({ total: 9, rows: [{ id: 'a' }, { id: 'b' }] });
    expect((await readShown(same, 6)).rows).toEqual([{ id: 'a' }, { id: 'b' }]);
  });
});

describe('a count (#542)', () => {
  it('asks for one row', () => {
    expect(listParams(new URLSearchParams('id=p1&kind=people&count=1'))?.countOnly).toBe(true);
    expect(listParams(new URLSearchParams('id=p1&kind=people'))).not.toHaveProperty('countOnly');
  });
});

describe('the rows', () => {
  it('a person: the nucleus card’s row, where they belong, and whether they can be opened (#542)', () => {
    const p = {
      individual: { ...name('1', 'Ana', 'Example'), inSrp: true, place: null, placeSync: null, household: null }, address: null, addressParts: null, roles: [], isResident: true,
      ageCategory: 'ADULT', devotionalHost: null, cautionWarning: null, participates: true, inSpaces: false, facilitates: false, participation: [], hidden: false, hide: null,
      nucleus: { name: 'Maple Court' }, isRegistered: null, canOpenDetails: null,
    } as PlacePersonAnswer;
    expect(personRow(p)).toMatchObject({ id: '1', name: 'Ana Example', familyFirst: 'Example, Ana', nucleus: 'Maple Court', hidden: false, canOpen: false });
    expect(personRow({ ...p, nucleus: null, canOpenDetails: true })).toMatchObject({ canOpen: true });
    expect(personRow({ ...p, nucleus: null }).nucleus).toBeUndefined();
  });
  it('a family: the nucleus card’s entry, and whether it may be changed here', () => {
    const ana = { ...name('1', 'Ana', 'Example'), inSrp: true }, bo = { ...name('2', 'Bo', 'Example'), inSrp: false };
    const f = { id: 'h1', contact: ana, members: [ana, bo], size: 4, address: ' ', srpState: 'IN_SRP', srpProblem: null, nucleus: null } as unknown as PlaceFamilyAnswer;
    expect(familyRow({ ...f, canChange: true }).canChange).toBe(true);
    expect(familyRow(f)).toMatchObject({ id: 'h1', key: 'h1', householdId: 'h1', title: 'Example household', address: null, size: 4, hidden: 2, srpState: 'IN_SRP', canChange: false });
    expect(familyRow(f).members.map(m => [m.name, m.isContact])).toEqual([['Ana Example', true], ['Bo Example', false]]);
    expect(familyRow({ ...f, nucleus: { name: 'Maple Court' } }).nucleus).toBe('Maple Court');
  });
  it('an activity: its line, and its nucleus or that it has none', () => {
    const a: PlaceActivityAnswer = {
      id: 'a1', title: 'Book 1, Sampleton', startDate: '2026-01-10', endDate: null, completed: false, nucleusId: 'n1', placeName: 'Maple Court',
      currentStudyItem: null, participants: { total: 1 }, facilitators: { people: [{ firstName: 'Ana', familyName: 'Example' }] },
    };
    expect(activityRow(a)).toEqual({ id: 'a1', line: 'Book 1, Sampleton · 1 participant · Ana', detail: 'Maple Court' });
    expect(activityRow({ ...a, nucleusId: null, placeName: 'Sampleton' }).detail).toBe('No nucleus');
    expect(activityRow({ ...a, completed: true, endDate: '2026-06-30' }).detail).toMatch(/^Maple Court · .*2026 – .*2026$/);
    // #655: as precisely as SRP holds them.
    expect(activityRow({ ...a, completed: true, endDate: '2026-06-01', endDatePrecision: 'MONTH' }).detail).toBe('Maple Court · Jan 10, 2026 – Jun 2026');
  });
});

describe('a place’s activities of one type (#538)', () => {
  it('ask for the type and keep it through the address', () => {
    const q = { kind: 'activities', ...ALL, search: '', sort: '', finished: false, type: 'jyg' } as const;
    expect(listQuery('p1', q)).toContain('type=jyg');
    expect(listParams(new URLSearchParams(listQuery('p1', q)))?.type).toBe('jyg');
    expect(listParams(new URLSearchParams('id=p1&kind=activities&type=x'))?.type).toBeNull();
  });
});

describe('a place list’s filters (#538)', () => {
  const q = { kind: 'people', ...ALL, search: '', sort: 'FAMILY_NAME', finished: false } as const;
  it('leave All out of the address', () => {
    expect(listQuery('p1', { ...q, filter: 'all', age: 'all' })).not.toMatch(/filter|age/);
    expect(listQuery('p1', { ...q, filter: 'resident', age: 'CHILD' })).toMatch(/filter=resident&age=CHILD/);
  });
  it('are asked of cluster-notebook as it names them', () => {
    expect(filterArgs({ filter: 'all', age: 'all' })).toEqual({ filter: 'ALL', ageCategory: null });
    expect(filterArgs({ filter: 'resident', age: 'ADULT' })).toEqual({ filter: 'RESIDENT', ageCategory: 'ADULT' });
    expect(filterArgs({ filter: 'devotional-host', age: 'all' })).toEqual({ filter: 'devotional-host', ageCategory: null });
  });
});
