import { describe, it, expect } from 'vitest';
import type { MergeActivityEntry, MergeHousehold, MergeLocalData } from './clusterNotebook';
import { activityEntryText, entryName, fieldLabel, householdText, localDataLines, mergeValueText, outcomeText } from './mergePreview';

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
