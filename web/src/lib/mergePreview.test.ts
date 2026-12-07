import { describe, it, expect } from 'vitest';
import type { MergeActivityEntry, MergeField, MergeHousehold, MergeLocalData, PersonMerge } from './clusterNotebook';
import { activityEntryText, choicesFor, defaultChoices, entryName, keeperPatch, mergeOpen, mergeStatusText, stepText, fieldLabel, householdText, localDataLines, mergeValueText, outcomeText } from './mergePreview';

const activity = { id: 'a1', activityType: 'sc' as const, title: 'Book 1, Westbrook', placeName: 'Maple Court', localityName: 'Westbrook' };
const entry = (over: Partial<MergeActivityEntry> = {}): MergeActivityEntry =>
  ({ activity, studyItemTitle: null, completed: false, role: 'PARTICIPANT', coFacilitator: false, outcome: 'MOVE', ...over });
const none: MergeLocalData = { roles: 0, hides: 0, cautions: 0, contacts: 0, linkedContacts: 0, items: 0, itemsBothHave: 0, spaceRecords: 0, login: false };

describe('fieldLabel', () => {
  it('names each field the preview can list', () => {
    expect(['firstName', 'familyName', 'sex', 'birthdate', 'address', 'phones', 'emails', 'devotionalHost'].map(fieldLabel))
      .toEqual(['First name', 'Family name', 'Sex', 'Birthdate', 'Address', 'Phones', 'Emails', 'Devotional host']);
  });
  it('shows a field it does not know by its own name', () => {
    expect(fieldLabel('nickname')).toBe('nickname');
  });
});

describe('mergeValueText', () => {
  it('not recorded is a dash, never a made-up value', () => {
    expect(mergeValueText('address', null)).toBe('—');
    expect(mergeValueText('phones', [])).toBe('—');
    expect(mergeValueText('firstName', '')).toBe('—');
  });
  it('plain words for the enums', () => {
    expect(mergeValueText('sex', 'FEMALE')).toBe('Female');
    expect(mergeValueText('sex', 'MALE')).toBe('Male');
    expect(mergeValueText('devotionalHost', 'HOST')).toBe('Host');
    expect(mergeValueText('devotionalHost', 'CO_HOST')).toBe('Co-host');
  });
  it('a birthdate, or an estimated one as its year', () => {
    expect(mergeValueText('birthdate', { date: '1990-04-02', estimated: false })).toBe('1990-04-02');
    expect(mergeValueText('birthdate', { date: '1990-01-01', estimated: true })).toBe('about 1990 (estimated)');
  });
  it('lists one per line', () => {
    expect(mergeValueText('phones', ['555-0100', '555-0101'])).toBe('555-0100\n555-0101');
  });
  it('text as it is', () => {
    expect(mergeValueText('address', '12 Elm Street')).toBe('12 Elm Street');
  });
});

describe('activityEntryText', () => {
  it("the activity's own roster: its title and the role", () => {
    expect(activityEntryText(entry())).toBe('Book 1, Westbrook — participant');
  });
  it('a study item, completed, as co-facilitator', () => {
    expect(activityEntryText(entry({ studyItemTitle: 'Book 2', completed: true, role: 'FACILITATOR', coFacilitator: true })))
      .toBe('Book 2, Westbrook — co-facilitator, completed');
  });
  it('a study item in an activity with no locality names its place', () => {
    expect(activityEntryText(entry({ activity: { ...activity, localityName: null }, studyItemTitle: 'Book 2' }))).toBe('Book 2, Maple Court — participant');
  });
  it('the name alone, for a to-do item', () => {
    expect(entryName(activity, 'Book 2')).toBe('Book 2, Westbrook');
    expect(entryName(activity, null)).toBe('Book 1, Westbrook');
  });
  it('a facilitator with no role recorded is just the title', () => {
    expect(activityEntryText(entry({ role: null }))).toBe('Book 1, Westbrook');
  });
});

describe('outcomeText', () => {
  it('says what happens to each entry', () => {
    expect(outcomeText('MOVE')).toBe('Moves to the person kept');
    expect(outcomeText('KEEPER_ALREADY_THERE')).toBe('The person kept is already there; this entry is removed');
    expect(outcomeText('BY_HAND')).toBe('Fix by hand in SRP');
  });
});

describe('householdText', () => {
  const h = (over: Partial<MergeHousehold>): MergeHousehold => ({ outcome: 'NONE', householdId: null, message: null, ...over });
  it("uses cluster-notebook's message when there is one", () => {
    expect(householdText(h({ outcome: 'REMOVE_LEAVES', message: 'They leave the Example household.' }))).toBe('They leave the Example household.');
  });
  it('falls back to plain words per outcome', () => {
    expect(householdText(h({ outcome: 'NONE' }))).toBe('The person removed is in no household.');
    expect(householdText(h({ outcome: 'REMOVE_LEAVES' }))).toBe('The person removed leaves their household.');
    expect(householdText(h({ outcome: 'REMOVE_HOUSEHOLD_ENDS' }))).toBe("The person removed leaves their household, which then ends.");
    expect(householdText(h({ outcome: 'SAME_HOUSEHOLD' }))).toBe('Both are in the same household; the person kept stays in it.');
  });
});

describe('localDataLines', () => {
  it('nothing to move', () => {
    expect(localDataLines(none)).toEqual(['Nothing else moves.']);
  });
  it('one line per kind, singular or plural, only the ones there are', () => {
    expect(localDataLines({ ...none, roles: 1, hides: 2, cautions: 1, contacts: 3, linkedContacts: 1, items: 4, spaceRecords: 2, login: true })).toEqual([
      '1 role', '2 hides', '1 caution', '3 contacts', "1 link as someone's contact", '4 items', '2 participation records', 'Their login',
    ]);
  });
  it('items both have keep the value of the person kept', () => {
    expect(localDataLines({ ...none, items: 3, itemsBothHave: 2 })).toEqual(['3 items (2 both have: the value of the person kept stays)']);
  });
});

describe('choosing the kept details (step 2)', () => {
  const f = (field: string, keepValue: unknown, removeValue: unknown, suggested: 'KEEP' | 'REMOVE' = 'KEEP'): MergeField =>
    ({ field, keepValue, removeValue, suggested, sentToSrp: true });

  it('starts from the suggested side', () => {
    expect(defaultChoices([f('firstName', 'Ada', 'Ben'), f('address', null, '1 Elm St', 'REMOVE')])).toEqual({ firstName: 'KEEP', address: 'REMOVE' });
  });

  it('the choices for each field', () => {
    expect(choicesFor(f('firstName', 'Ada', 'Ben'))).toEqual(['KEEP', 'REMOVE']);
    // A first name, sex or birthdate can't be cleared, so a missing one can't be chosen.
    expect(choicesFor(f('firstName', 'Ada', null))).toEqual(['KEEP']);
    expect(choicesFor(f('sex', 'FEMALE', null))).toEqual(['KEEP']);
    expect(choicesFor(f('birthdate', { date: '1990-01-01', estimated: true }, null))).toEqual(['KEEP']);
    expect(choicesFor(f('address', '1 Elm St', null))).toEqual(['KEEP', 'REMOVE']);
    // Both, for phones and emails when each has some.
    expect(choicesFor(f('phones', ['555-0100'], ['555-0101']))).toEqual(['KEEP', 'REMOVE', 'BOTH']);
    expect(choicesFor(f('emails', [], ['b@example.org']))).toEqual(['KEEP', 'REMOVE']);
    // A field this page doesn't know stays as the person kept has it.
    expect(choicesFor(f('nickname', 'A', 'B'))).toEqual(['KEEP']);
  });

  it('the suggested side is not offered when it is not a choice', () => {
    expect(defaultChoices([f('firstName', 'Ada', null, 'REMOVE')])).toEqual({ firstName: 'KEEP' });
  });

  it('keeping every value of the person kept sends no patch', () => {
    expect(keeperPatch([f('firstName', 'Ada', 'Ben')], { firstName: 'KEEP' })).toBeNull();
  });

  it("takes the other person's values as the edit form would send them", () => {
    const fields = [
      f('firstName', 'Ada', 'Ben'), f('familyName', 'Example', null), f('sex', 'FEMALE', 'MALE'),
      f('address', null, '1 Elm St'), f('devotionalHost', 'HOST', null), f('phones', ['555-0100'], []),
    ];
    const choices = { firstName: 'REMOVE', familyName: 'REMOVE', sex: 'REMOVE', address: 'REMOVE', devotionalHost: 'REMOVE', phones: 'REMOVE' } as const;
    expect(keeperPatch(fields, choices)).toEqual({ firstName: 'Ben', familyName: null, sex: 'MALE', address: '1 Elm St', devotionalHost: null, phones: [] });
  });

  it('a birthdate, or an estimated one as its year', () => {
    expect(keeperPatch([f('birthdate', null, { date: '1970-03-12', estimated: false })], { birthdate: 'REMOVE' })).toEqual({ birthdate: '1970-03-12' });
    expect(keeperPatch([f('birthdate', null, { date: '1970-01-01', estimated: true })], { birthdate: 'REMOVE' })).toEqual({ estimatedBirthYear: 1970 });
  });

  it('both: the kept list first, then the other (cluster-notebook drops repeats)', () => {
    expect(keeperPatch([f('emails', ['a@example.org'], ['b@example.org'])], { emails: 'BOTH' })).toEqual({ emails: ['a@example.org', 'b@example.org'] });
  });

  it('a choice that is not offered for the field is ignored', () => {
    expect(keeperPatch([f('firstName', 'Ada', null), f('nickname', 'A', 'B')], { firstName: 'REMOVE', nickname: 'REMOVE' })).toBeNull();
  });
});

describe('mergeStatusText', () => {
  const m = (status: PersonMerge['status'], over: Partial<PersonMerge> = {}): PersonMerge => ({
    id: 'm1', keepId: 'k', removeId: 'r', keepName: 'Ada Example', removeName: 'Ben Example', status, code: null, message: null,
    steps: [], srpChanged: false, requestedAt: '2026-12-06T10:00:00Z', finishedAt: null, ...over,
  });
  it('says what is happening in plain words', () => {
    expect(mergeStatusText(m('PENDING'))).toBe('Waiting to start.');
    expect(mergeStatusText(m('RUNNING'))).toBe('Merging…');
    expect(mergeStatusText(m('WAITING'))).toBe('Waiting for the things to do by hand in SRP.');
    expect(mergeStatusText(m('DONE'))).toBe('Done: Ben Example has been merged into Ada Example.');
    expect(mergeStatusText(m('FAILED'))).toBe('Stopped. Nothing was changed in SRP.');
    expect(mergeStatusText(m('PARTLY_DONE'))).toBe('Stopped part-way: SRP has been partly changed.');
    expect(mergeStatusText(m('ABANDONED'))).toBe('Abandoned.');
  });
  it("adds cluster-notebook's message when there is one", () => {
    expect(mergeStatusText(m('FAILED', { message: 'SRP refused the change.' }))).toBe('Stopped. Nothing was changed in SRP. SRP refused the change.');
  });
  it('a merge that is still going', () => {
    expect(['PENDING', 'RUNNING', 'WAITING'].map(s => mergeOpen(m(s as PersonMerge['status'])))).toEqual([true, true, true]);
    expect(['DONE', 'FAILED', 'PARTLY_DONE', 'ABANDONED'].map(s => mergeOpen(m(s as PersonMerge['status'])))).toEqual([false, false, false, false]);
  });
});

describe('stepText', () => {
  it('names each step', () => {
    expect(['KEEPER_DETAILS', 'ROSTER_MOVE', 'HOUSEHOLD', 'BY_HAND', 'SRP_DELETE', 'LOCAL_MOVE', 'OTHER'].map(stepText)).toEqual([
      'Update the details of the person kept', 'Move an activity entry', 'Take the person removed out of their household',
      'Wait for the things to do by hand in SRP', 'Delete the person removed in SRP', 'Move the rest here and delete the person removed', 'OTHER',
    ]);
  });
});
