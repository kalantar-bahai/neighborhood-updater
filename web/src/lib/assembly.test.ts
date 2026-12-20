import { describe, expect, it } from 'vitest';
import { assemblyChange, assemblyData, assemblyDot, assemblyWaiting, officeHolder, officesFrom, officesText, ownTitles, type Assembly, type AssemblyMember } from './assembly';

const member = (id: string, name: string, offices: AssemblyMember['offices'] = []): AssemblyMember => ({ id, name, inSrp: true, canOpen: true, offices, sync: null });
const a: Assembly = { canEdit: true, members: [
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
  expect(assemblyData({ canEdit: false, members: [
    { individual: person('2', 'Bo'), canOpenDetails: true, offices: [{ office: 'CHAIR', title: null }] },
    { individual: person('1', 'Ana'), canOpenDetails: false, offices: [{ office: null, title: 'librarian' }] }] })).toEqual({
    canEdit: false, members: [
      { id: '2', name: 'Bo Example', inSrp: true, canOpen: true, offices: [{ office: 'CHAIR', title: null }], sync: null },
      { id: '1', name: 'Ana Example', inSrp: true, canOpen: false, offices: [{ office: null, title: 'librarian' }], sync: null }] });
});

describe('the assistant secretary and the tags in SRP (#535)', () => {
  it('is a fifth office, read after the treasurer', () => {
    expect(officesText([{ office: 'ASSISTANT_SECRETARY', title: null }, { office: null, title: 'librarian' }])).toBe('Assistant secretary, librarian');
  });
  it('lets a change name at most one of the five, as SRP keeps one tag a person', () => {
    const two = [{ office: 'CHAIR', title: null }, { office: 'ASSISTANT_SECRETARY', title: null }];
    expect(assemblyChange({ id: 'p1', action: 'member', individualId: 'i1', offices: two })).toBeNull();
    const one = [{ office: 'ASSISTANT_SECRETARY', title: null }, { office: null, title: 'librarian' }, { office: null, title: 'host' }];
    expect(assemblyChange({ id: 'p1', action: 'member', individualId: 'i1', offices: one })).not.toBeNull();
  });
  const sync = (status: NonNullable<AssemblyMember['sync']>['status'], code: string | null = null) => ({ ...member('1', 'Ana Example'), sync: { status, code, requestedAt: 'x' } });
  it('gives each member a dot: green when SRP has their tag, yellow on its way, red here only or not taken', () => {
    expect(assemblyDot(member('1', 'Ana Example'))).toEqual({ color: 'green', label: 'In SRP' });
    expect(assemblyDot(sync('ON_ITS_WAY'))).toEqual({ color: 'amber', label: 'On its way to SRP' });
    expect(assemblyDot(sync('NOT_SENT', 'NOT_IN_SRP'))).toEqual({ color: 'red', label: 'Here only: not in SRP' });
    expect(assemblyDot(sync('NOT_SENT', 'OTHER_LOCALITY'))).toEqual({ color: 'red', label: 'Here only: SRP has them in another locality' });
    expect(assemblyDot(sync('NOT_SENT', 'NO_TAG'))).toEqual({ color: 'red', label: 'Here only, not sent to SRP' });
    expect(assemblyDot(sync('NOT_SENT', 'TAG_DIFFERS'))).toEqual({ color: 'red', label: 'SRP says something else for them. Edit them here to send this.' });
    expect(assemblyDot(sync('REFUSED'))).toEqual({ color: 'red', label: 'SRP refused this change' });
    expect(assemblyDot(sync('REFUSED', 'COMMENTS_LAYOUT'))?.label).toBe("SRP's comment needs tidying in SRP before this can be sent");
    expect(assemblyDot(sync('FAILED'))?.color).toBe('red');
    expect(assemblyDot(sync('CONFLICT'))).toEqual({ color: 'red', label: 'SRP has a different Assembly tag for them. Your change was not sent.' });
  });
  it('waits while any member is on their way', () => {
    expect(assemblyWaiting(null)).toBe(false);
    expect(assemblyWaiting({ canEdit: true, members: [member('1', 'Ana Example'), sync('ON_ITS_WAY')] })).toBe(true);
    expect(assemblyWaiting({ canEdit: true, members: [sync('REFUSED')] })).toBe(false);
  });
  it('reads each member’s sync, none meaning SRP has it', () => {
    const individual = { id: 'i1', firstName: 'Ana', familyName: 'Example', inSrp: true } as never;
    const s = { status: 'ON_ITS_WAY' as const, code: null, requestedAt: 'x' };
    expect(assemblyData({ canEdit: false, members: [{ individual, canOpenDetails: false, offices: [], sync: s }] }).members[0].sync).toEqual(s);
    expect(assemblyData({ canEdit: false, members: [{ individual, canOpenDetails: false, offices: [] }] }).members[0].sync).toBeNull();
  });
});
