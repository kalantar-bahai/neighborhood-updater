import { describe, expect, it } from 'vitest';
import { activityRow, familyRow, listParams, listQuery, personRow, type PlaceActivityAnswer, type PlaceFamilyAnswer, type PlacePersonAnswer } from './placeLists';

const name = (id: string, firstName: string, familyName: string) => ({ id, firstName, familyName, middleNames: null, nickname: null });
const ALL = { side: 'EVERYONE', registered: 'ALL' } as const;

describe("what a place's list is asked for", () => {
  it('survives the trip through the address', () => {
    const q = { kind: 'people', side: 'NOT_IN_NUCLEUS', registered: 'REGISTERED', search: 'ana & bo', sort: 'FIRST_NAME', finished: false } as const;
    expect(listParams(new URLSearchParams(`${listQuery('p1', q)}&offset=50`))).toEqual({ ...q, id: 'p1', offset: 50 });
  });
  it('takes nothing it does not know', () => {
    const read = (s: string) => listParams(new URLSearchParams(s));
    expect(read('id=p1&kind=other')).toBeNull();
    expect(read('kind=people')).toBeNull();
    expect(read('id=p1&kind=people&side=x&registered=x&sort=x&offset=-3'))
      .toEqual({ id: 'p1', kind: 'people', ...ALL, search: '', sort: 'FAMILY_NAME', finished: false, offset: 0 });
    expect(read('id=p1&kind=families&sort=FIRST_NAME')?.sort).toBe('NAME');
  });
});

describe('the rows', () => {
  it('a person: both ways to write the name, where they belong, and whether they can be opened', () => {
    const p: PlacePersonAnswer = {
      individual: { ...name('1', 'Ana', 'Example'), inSrp: true, placeSync: null, household: { size: 3 } }, roles: [], isResident: true, ageCategory: 'ADULT',
      devotionalHost: null, cautionWarning: null, participates: true, facilitates: false, nucleus: { name: 'Maple Court' }, isRegistered: null, canOpenDetails: null,
    };
    expect(personRow(p)).toMatchObject({ id: '1', name: 'Ana Example', familyFirst: 'Example, Ana', nucleus: 'Maple Court', householdSize: 3, canOpen: false });
    expect(personRow({ ...p, nucleus: null, canOpenDetails: true, individual: { ...p.individual, household: null } })).toMatchObject({ nucleus: null, householdSize: 0, canOpen: true });
  });
  it('a family: the contact marked, and how many the user can’t see', () => {
    const ana = { ...name('1', 'Ana', 'Example'), inSrp: true }, bo = { ...name('2', 'Bo', 'Example'), inSrp: false };
    const f: PlaceFamilyAnswer = { id: 'h1', contact: ana, members: [ana, bo], size: 4, address: ' ', nucleus: null, openableMemberIds: ['2'] };
    expect(familyRow(f)).toEqual({ id: 'h1', title: 'Example household', address: null, size: 4, hidden: 2, nucleus: null, members: [
      { id: '1', name: 'Ana Example', inSrp: true, isContact: true, canOpen: false }, { id: '2', name: 'Bo Example', inSrp: false, isContact: false, canOpen: true }] });
  });
  it('an activity: its line, and its nucleus or that it has none', () => {
    const a: PlaceActivityAnswer = {
      id: 'a1', title: 'Book 1, Sampleton', startDate: '2026-01-10', endDate: null, completed: false, nucleusId: 'n1', placeName: 'Maple Court',
      currentStudyItem: null, participants: { total: 1 }, facilitators: { people: [{ firstName: 'Ana', familyName: 'Example' }] },
    };
    expect(activityRow(a)).toEqual({ id: 'a1', line: 'Book 1, Sampleton · 1 participant · Ana', detail: 'Maple Court' });
    expect(activityRow({ ...a, nucleusId: null, placeName: 'Sampleton' }).detail).toBe('No nucleus');
    expect(activityRow({ ...a, completed: true, endDate: '2026-06-30' }).detail).toMatch(/^Maple Court · .*2026 – .*2026$/);
  });
});
