import { describe, expect, it } from 'vitest';
import { assemblyChange, assemblyData, officeHolder, officesFrom, officesText, ownTitles, type Assembly, type AssemblyMember } from './assembly';

const member = (id: string, name: string, offices: AssemblyMember['offices'] = []): AssemblyMember => ({ id, name, inSrp: true, canOpen: true, offices });
const a: Assembly = { email: null, phone: null, canEdit: true, members: [
  member('1', 'Ana Example', [{ office: 'CHAIR', title: null }]),
  member('2', 'Bo Example', [{ office: null, title: 'recording secretary' }, { office: 'TREASURER', title: null }]),
  member('3', 'Cy Example'),
] };

describe("an Assembly's offices", () => {
  it('read as one line, the four first', () => {
    expect(a.members.map(m => officesText(m.offices))).toEqual(['Chair', 'Treasurer, recording secretary', '']);
  });
  it('know who else holds one, so it isn’t offered twice', () => {
    expect(officeHolder(a, 'CHAIR', '2')).toBe('Ana Example');
    expect(officeHolder(a, 'CHAIR', '1')).toBeNull();
    expect(officeHolder(a, 'SECRETARY', '1')).toBeNull();
  });
  it('come from the ticks and the Assembly’s own wording, each once', () => {
    expect(ownTitles(a.members[1].offices)).toBe('recording secretary');
    expect(officesFrom(['SECRETARY', 'CHAIR'], ' Recording secretary, ,librarian,Librarian ')).toEqual([
      { office: 'CHAIR', title: null }, { office: 'SECRETARY', title: null },
      { office: null, title: 'Recording secretary' }, { office: null, title: 'librarian' }]);
    expect(officesFrom([], '')).toEqual([]);
  });
});

describe('a change sent by the card', () => {
  it('is email, phone or both, trimmed, blank meaning cleared', () => {
    expect(assemblyChange({ id: 'p1', action: 'contact', email: ' lsa@example.org ' })).toEqual({ id: 'p1', action: 'contact', contact: { email: 'lsa@example.org' } });
    expect(assemblyChange({ id: 'p1', action: 'contact', phone: '' })).toEqual({ id: 'p1', action: 'contact', contact: { phone: null } });
    expect(assemblyChange({ id: 'p1', action: 'contact' })).toBeNull();
    expect(assemblyChange({ id: 'p1', action: 'contact', phone: 5 })).toBeNull();
  });
  it('is a member with their offices, or a member removed', () => {
    const offices = [{ office: 'CHAIR', title: null }, { office: null, title: 'librarian' }];
    expect(assemblyChange({ id: 'p1', action: 'member', individualId: 'i1', offices })).toEqual({ id: 'p1', action: 'member', individualId: 'i1', offices });
    expect(assemblyChange({ id: 'p1', action: 'remove', individualId: 'i1' })).toEqual({ id: 'p1', action: 'remove', individualId: 'i1' });
  });
  it('is refused when anything is missing or unknown, so offices are never cleared by accident', () => {
    for (const bad of [null, 'x', {}, { id: 'p1', action: 'other' }, { id: 'p1', action: 'remove' }, { id: 'p1', action: 'member', individualId: 'i1' },
      { id: 'p1', action: 'member', individualId: 'i1', offices: [{ office: 'KING', title: null }] }, { id: 'p1', action: 'member', individualId: 'i1', offices: [{ office: null, title: ' ' }] }]) {
      expect(assemblyChange(bad)).toBeNull();
    }
  });
});

it("reads cluster-notebook's answer, in its order", () => {
  const person = (id: string, firstName: string) => ({ id, firstName, familyName: 'Example', middleNames: null, nickname: null, inSrp: true });
  expect(assemblyData({ email: null, phone: '555-0142', canEdit: false, members: [
    { individual: person('2', 'Bo'), canOpenDetails: true, offices: [{ office: 'CHAIR', title: null }] },
    { individual: person('1', 'Ana'), canOpenDetails: false, offices: [{ office: null, title: 'librarian' }] }] })).toEqual({
    email: null, phone: '555-0142', canEdit: false, members: [
      { id: '2', name: 'Bo Example', inSrp: true, canOpen: true, offices: [{ office: 'CHAIR', title: null }] },
      { id: '1', name: 'Ana Example', inSrp: true, canOpen: false, offices: [{ office: null, title: 'librarian' }] }] });
});
