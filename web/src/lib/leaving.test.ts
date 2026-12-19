import { describe, expect, it } from 'vitest';
import type { Household, LeavingHousehold, NucleusPerson } from './clusterNotebook';
import { familyEntries } from './households';
import { birthdatePeople, leavingText } from './leaving';

// #489: someone taken out of a family, and SRP hasn't taken that.
const named = (id: string, firstName: string) => ({ id, firstName, familyName: 'Example', middleNames: null, nickname: null });
const bob = named('b', 'Bob'), ana = named('a', 'Ana');
const leaving = (over: Partial<LeavingHousehold> = {}): LeavingHousehold => ({ individual: bob, status: 'REFUSED', code: 'SRP_CONFLICT', householdContact: ana, ...over });

describe('leavingText', () => {
  it('waiting: only where it is going', () => {
    expect(leavingText(leaving({ status: 'WAITING', code: null }), 'Bob Example', true)).toBe("Leaving Ana Example's family: on its way to SRP");
  });
  it('refused: who, which family, why', () => {
    expect(leavingText(leaving(), 'Bob Example', true)).toBe("SRP did not take Bob Example out of Ana Example's family. It was changed in SRP since we last looked.");
    expect(leavingText(leaving({ code: 'OTHER_HOUSEHOLD_CONTACT', householdContact: null }), 'Bob Example', true))
      .toBe('SRP did not take Bob Example out of their old family. Someone in it is the contact of another SRP household.');
    expect(leavingText(leaving({ code: 'O026' }), 'Bob Example', true)).toBe("SRP did not take Bob Example out of Ana Example's family (code O026).");
    expect(leavingText(leaving({ code: null }), 'Bob Example', true)).toBe("SRP did not take Bob Example out of Ana Example's family.");
  });
  it('two birthdates: the next step only for those who may take it', () => {
    const l = leaving({ code: 'BIRTHDATE_MISMATCH' });
    expect(leavingText(l, 'Bob Example', true)).toBe("SRP did not take Bob Example out of Ana Example's family. SRP holds two different birthdates for someone in it. Check the birthdates and enter them again, then send again.");
    expect(leavingText(l, 'Bob Example', false)).toBe("SRP did not take Bob Example out of Ana Example's family. SRP holds two different birthdates for someone in it.");
  });
});

describe('leavingText on the family itself', () => {
  it('says this family; the reason only when the family does not already give it', () => {
    expect(leavingText(leaving(), 'Bob Example', true, { problem: null })).toBe('SRP did not take Bob Example out of this family. It was changed in SRP since we last looked.');
    expect(leavingText(leaving(), 'Bob Example', true, { problem: 'SRP_CONFLICT' })).toBe('SRP did not take Bob Example out of this family.');
    expect(leavingText(leaving({ code: 'O026' }), 'Bob Example', true, { problem: 'O026' })).toBe('SRP did not take Bob Example out of this family.');
  });
});

describe('birthdatePeople', () => {
  it("the household's contact first, then the one who left, then the rest, each once", () => {
    const l = leaving({ code: 'BIRTHDATE_MISMATCH' });
    expect(birthdatePeople(l, { id: 'b', name: 'Bob Example' }, [{ id: 'c', name: 'Cy Example' }, { id: 'a', name: 'Ana Example' }]).map(p => p.id)).toEqual(['a', 'b', 'c']);
    expect(birthdatePeople({ ...l, householdContact: null }, { id: 'b', name: 'Bob Example' })).toEqual([{ id: 'b', name: 'Bob Example' }]);
  });
  it('only for that code', () => {
    expect(birthdatePeople(leaving(), { id: 'b', name: 'Bob Example' })).toEqual([]);
  });
});

describe('familyEntries', () => {
  const household = (over: object = {}) => ({ id: 'h1', contact: { ...ana, inSrp: true }, members: [{ ...ana, inSrp: true }], size: 1, address: null, srpState: 'WAITING', srpProblem: null, ...over }) as Household;
  const person = (over: object = {}) => ({ individual: { ...bob, inSrp: true, place: null, placeSync: null, household: null }, isResident: true, hidden: false, address: null, ageCategory: null, ...over }) as NucleusPerson;
  it("is on the family they left and on the person's own row", () => {
    const entries = familyEntries([household({ leaving: [leaving()] })], [person({ leavingHousehold: leaving() })]);
    expect(entries.map(e => [e.title, e.leaving?.map(l => l.individual?.id)])).toEqual([['Ana Example', ['b']], ['Bob Example', ['b']]]);
  });
  it('nothing when no one is leaving', () => {
    expect(familyEntries([household({ leaving: [] })], [person({ leavingHousehold: null })]).some(e => 'leaving' in e)).toBe(false);
  });
});
