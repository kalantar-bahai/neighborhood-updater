import { describe, it, expect } from 'vitest';
import type { AdminPerson, MergeBook, MergeActivityEntry, MergeField, MergeHousehold, MergeLocalData, MergePreview, PersonMerge } from './clusterNotebook';
import { keeperRecords, bookLines, booksSummary, needsSrpCheck, outOfReachLines, srpCheckFailed, abandonText, activityEntryText, byHandLines, canAbandon, canRecheck, canRetry, checkedText, choicesFor, defaultChoices, differs, editStart, entryName, keeperPatch, mergeErrors, mergeOpen, mergeStatusText, stepText, fieldLabel, householdText, localDataLines, mergeValueText, outcomeText, removeCandidates, unarchiveFirstNote } from './mergePreview';

const activity = { id: 'a1', activityType: 'sc' as const, title: 'Book 1, Westbrook', placeName: 'Maple Court', localityName: 'Westbrook' };
const entry = (over: Partial<MergeActivityEntry> = {}): MergeActivityEntry =>
  ({ activity, studyItemTitle: null, completed: false, role: 'PARTICIPANT', coFacilitator: false, outcome: 'MOVE', ...over });
const none: MergeLocalData = { roles: 0, cautions: 0, contacts: 0, linkedContacts: 0, items: 0, itemsBothHave: 0, spaceRecords: 0, login: false };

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
  // Owner (2026-12-12): no estimated birth year anywhere; an estimated birthdate is shown as the age it works out to.
  it('a birthdate, or an estimated one as its age', () => {
    expect(mergeValueText('birthdate', { date: '1990-04-02', estimated: false }, '2026-12-06')).toBe('1990-04-02');
    expect(mergeValueText('birthdate', { date: '1990-01-01', estimated: true }, '2026-12-06')).toBe('about 36 (estimated age)');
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
    expect(localDataLines({ ...none, roles: 1, cautions: 1, contacts: 3, linkedContacts: 1, items: 4, spaceRecords: 2, login: true })).toEqual([
      '1 role', '1 caution', '3 contacts', "1 link as someone's contact", '4 items', '2 participation records', 'Their login',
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
    expect(choicesFor(f('firstName', 'Ada', 'Ben'))).toEqual(['KEEP', 'REMOVE', 'EDIT']);
    // A first name, sex or birthdate can't be cleared, so a missing one can't be chosen.
    expect(choicesFor(f('firstName', 'Ada', null))).toEqual(['KEEP', 'EDIT']);
    expect(choicesFor(f('sex', 'FEMALE', null))).toEqual(['KEEP', 'EDIT']);
    expect(choicesFor(f('sex', 'FEMALE', 'MALE'))).toEqual(['KEEP', 'REMOVE', 'EDIT']);
    expect(choicesFor(f('birthdate', { date: '1990-01-01', estimated: true }, null))).toEqual(['KEEP', 'EDIT']);
    expect(choicesFor(f('address', '1 Elm St', null))).toEqual(['KEEP', 'REMOVE', 'EDIT']);
    // Both, for phones and emails when each has some.
    expect(choicesFor(f('phones', ['555-0100'], ['555-0101']))).toEqual(['KEEP', 'REMOVE', 'BOTH', 'EDIT']);
    expect(choicesFor(f('emails', [], ['b@example.org']))).toEqual(['KEEP', 'REMOVE', 'EDIT']);
    // A field this page doesn't know stays as the person kept has it.
    expect(choicesFor(f('nickname', 'A', 'B'))).toEqual(['KEEP']);
  });

  it('a detail that is the same for both: keep it or type another', () => {
    expect(choicesFor({ ...f('address', '1 Elm St', '1 Elm St'), differs: false })).toEqual(['KEEP', 'EDIT']);
    expect(choicesFor({ ...f('phones', ['555-0100'], ['555-0100']), differs: false })).toEqual(['KEEP', 'EDIT']);
    expect(choicesFor({ ...f('nickname', 'A', 'A'), differs: false })).toEqual(['KEEP']);
  });

  it('a shared wrong address can be replaced', () => {
    expect(keeperPatch([{ ...f('address', '1 Elm St', '1 Elm St'), differs: false }], { address: 'EDIT' }, { address: '2 Oak St' })).toEqual({ address: '2 Oak St' });
  });

  it('tells which details differ (a missing flag counts as differing)', () => {
    expect(differs(f('address', 'a', 'b'))).toBe(true);
    expect(differs({ ...f('address', 'a', 'a'), differs: false })).toBe(false);
  });

  it('the suggested side is not offered when it is not a choice', () => {
    expect(defaultChoices([f('firstName', 'Ada', null, 'REMOVE')])).toEqual({ firstName: 'KEEP' });
  });

  it('keeping every value of the person kept sends no patch', () => {
    expect(keeperPatch([f('firstName', 'Ada', 'Ben')], { firstName: 'KEEP' }, {})).toBeNull();
  });

  it("takes the other person's values as the edit form would send them", () => {
    const fields = [
      f('firstName', 'Ada', 'Ben'), f('familyName', 'Example', null), f('sex', 'FEMALE', 'MALE'),
      f('address', null, '1 Elm St'), f('devotionalHost', 'HOST', null), f('phones', ['555-0100'], []),
    ];
    const choices = { firstName: 'REMOVE', familyName: 'REMOVE', sex: 'REMOVE', address: 'REMOVE', devotionalHost: 'REMOVE', phones: 'REMOVE' } as const;
    expect(keeperPatch(fields, choices, {})).toEqual({ firstName: 'Ben', familyName: null, sex: 'MALE', address: '1 Elm St', devotionalHost: null, phones: [] });
  });

  it('a birthdate, or an estimated one as the year on record, never shifted', () => {
    expect(keeperPatch([f('birthdate', null, { date: '1970-03-12', estimated: false })], { birthdate: 'REMOVE' }, {}, '2026-12-06')).toEqual({ birthdate: '1970-03-12' });
    expect(keeperPatch([f('birthdate', null, { date: '1970-01-01', estimated: true })], { birthdate: 'REMOVE' }, {}, '2026-12-06')).toEqual({ estimatedBirthYear: 1970 });
  });

  it('both: the kept list first, then the other (cluster-notebook drops repeats)', () => {
    expect(keeperPatch([f('emails', ['a@example.org'], ['b@example.org'])], { emails: 'BOTH' }, {})).toEqual({ emails: ['a@example.org', 'b@example.org'] });
  });

  it('a choice that is not offered for the field is ignored', () => {
    expect(keeperPatch([f('firstName', 'Ada', null), f('nickname', 'A', 'B')], { firstName: 'REMOVE', nickname: 'REMOVE' }, {})).toBeNull();
  });
});

describe('typing a new value (owner: "the user should be able to edit the final fields")', () => {
  const f = (field: string, keepValue: unknown, removeValue: unknown): MergeField => ({ field, keepValue, removeValue, suggested: 'KEEP', sentToSrp: true });
  const today = '2026-12-06';

  it('starts the typed value from the side chosen so far', () => {
    expect(editStart(f('address', '1 Elm St', '2 Oak St'), 'REMOVE')).toBe('2 Oak St');
    expect(editStart(f('phones', ['555-0100'], ['555-0101']), 'BOTH')).toBe('555-0100\n555-0101');
    expect(editStart(f('birthdate', { date: '1990-01-01', estimated: true }, null), 'KEEP', today)).toBe('36');
    expect(editStart(f('birthdate', { date: '1990-04-02', estimated: false }, null), 'KEEP')).toBe('1990-04-02');
    expect(editStart(f('devotionalHost', 'HOST', null), 'KEEP')).toBe('HOST');
    expect(editStart(f('sex', 'FEMALE', 'MALE'), 'REMOVE')).toBe('MALE');
    expect(editStart(f('familyName', null, null), 'KEEP')).toBe('');
  });

  it('a third address, a family name cleared, phones one per line', () => {
    const fields = [f('address', '1 Elm St', '2 Oak St'), f('familyName', 'Example', 'Sample'), f('phones', ['555-0100'], ['555-0101'])];
    const choices = { address: 'EDIT', familyName: 'EDIT', phones: 'EDIT' } as const;
    expect(keeperPatch(fields, choices, { address: ' 3 Pine Rd ', familyName: '', phones: '555-0102\n\n555-0102\n555-0103' }))
      .toEqual({ address: '3 Pine Rd', familyName: null, phones: ['555-0102', '555-0103'] });
  });

  it('a birthdate, or an estimated age sent as this year minus the age', () => {
    const fields = [f('birthdate', { date: '1990-01-01', estimated: true }, { date: '1991-01-01', estimated: true })];
    expect(keeperPatch(fields, { birthdate: 'EDIT' }, { birthdate: '41' }, today)).toEqual({ estimatedBirthYear: 1985 });
    expect(keeperPatch(fields, { birthdate: 'EDIT' }, { birthdate: '1985-06-30' }, today)).toEqual({ birthdate: '1985-06-30' });
    // The kept age typed back unchanged sends nothing.
    expect(keeperPatch(fields, { birthdate: 'EDIT' }, { birthdate: '36' }, today)).toBeNull();
  });

  it('devotional host chosen from the three', () => {
    expect(keeperPatch([f('devotionalHost', 'HOST', 'CO_HOST')], { devotionalHost: 'EDIT' }, { devotionalHost: '' })).toEqual({ devotionalHost: null });
  });

  it('sex chosen from the two', () => {
    expect(keeperPatch([{ ...f('sex', 'FEMALE', 'FEMALE'), differs: false }], { sex: 'EDIT' }, { sex: 'MALE' })).toEqual({ sex: 'MALE' });
  });

  it("typing the kept person's own value sends nothing", () => {
    expect(keeperPatch([f('address', '1 Elm St', '2 Oak St')], { address: 'EDIT' }, { address: '1 Elm St' })).toBeNull();
  });

  it("checks the typed values as the person edit form does, for the fields shown", () => {
    const fields = [f('firstName', 'Ada', 'Ben'), f('birthdate', { date: '1990-01-01', estimated: true }, null), f('address', '1 Elm St', '2 Oak St')];
    const choices = { firstName: 'EDIT', birthdate: 'EDIT', address: 'EDIT' } as const;
    expect(mergeErrors(fields, choices, { firstName: ' ', birthdate: '130', address: '' }, { inSrp: true, today }))
      .toEqual({ firstName: 'Enter a first name', birthdate: 'Enter an age from 0 to 120.', address: 'Enter an address' });
    expect(mergeErrors(fields, choices, { firstName: 'Ada', birthdate: '2030-01-01', address: '3 Pine Rd' }, { inSrp: true, today }))
      .toEqual({ birthdate: "Birthdate can't be in the future" });
    expect(mergeErrors(fields, choices, { firstName: 'Ada', birthdate: '41', address: '' }, { inSrp: false, today })).toEqual({});
  });

  it("doesn't flag details that aren't shown (they don't differ, so the page doesn't know them)", () => {
    expect(mergeErrors([f('address', '1 Elm St', '2 Oak St')], { address: 'REMOVE' }, {}, { inSrp: true, today })).toEqual({});
  });
});

describe('mergeStatusText', () => {
  const m = (status: PersonMerge['status'], over: Partial<PersonMerge> = {}): PersonMerge => ({
    id: 'm1', keepId: 'k', removeId: 'r', keepName: 'Ada Example', removeName: 'Ben Example', status, code: null, message: null,
    steps: [], srpChanged: false, requestedAt: '2026-12-06T10:00:00Z', finishedAt: null, byHandItems: [], byHandCheckedAt: null, ...over,
  });
  it('says what is happening in plain words', () => {
    expect(mergeStatusText(m('PENDING'))).toBe('Waiting to start.');
    expect(mergeStatusText(m('RUNNING'))).toBe('Merging…');
    expect(mergeStatusText(m('WAITING'))).toBe('Waiting for the things to do by hand in SRP.');
    expect(mergeStatusText(m('DONE'))).toBe('Done: Ben Example has been merged into Ada Example.');
    expect(mergeStatusText(m('FAILED'))).toBe('Stopped. Nothing was changed in SRP.');
    expect(mergeStatusText(m('PARTLY_DONE'))).toBe('Stopped part-way: SRP has been partly changed.');
    expect(mergeStatusText(m('ABANDONED'))).toBe('Stopped by hand.');
  });
  it("waiting because SRP can't take a step yet (a step not switched on yet)", () => {
    expect(mergeStatusText(m('WAITING', { code: 'SRP_CANNOT_TAKE_YET', message: 'Roster moves are not sent yet.' })))
      .toBe("Waiting: SRP can't take the next step yet. Roster moves are not sent yet.");
    expect(mergeStatusText(m('PENDING', { code: 'SRP_CANNOT_TAKE_YET' }))).toBe("Waiting: SRP can't take the next step yet.");
    expect(mergeStatusText(m('WAITING', { code: 'WAITING_FOR_SRP_BY_HAND' }))).toBe('Waiting for the things to do by hand in SRP.');
  });

  it("adds cluster-notebook's message when there is one", () => {
    expect(mergeStatusText(m('FAILED', { message: 'SRP refused the change.' }))).toBe('Stopped. Nothing was changed in SRP. SRP refused the change.');
  });
  it('a merge that is still going', () => {
    expect(['PENDING', 'RUNNING', 'WAITING'].map(s => mergeOpen(m(s as PersonMerge['status'])))).toEqual([true, true, true]);
    expect(['DONE', 'FAILED', 'PARTLY_DONE', 'ABANDONED'].map(s => mergeOpen(m(s as PersonMerge['status'])))).toEqual([false, false, false, false]);
  });
});

describe('what can be done with a merge', () => {
  const m = (status: PersonMerge['status'], srpChanged = false): PersonMerge => ({
    id: 'm1', keepId: 'k', removeId: 'r', keepName: 'Ada Example', removeName: 'Ben Example', status, code: null, message: null,
    steps: [], srpChanged, requestedAt: '2026-12-06T10:00:00Z', finishedAt: null, byHandItems: [], byHandCheckedAt: null,
  });
  it('abandon: any status but running, done or abandoned', () => {
    expect((['PENDING', 'WAITING', 'FAILED', 'PARTLY_DONE'] as const).map(s => canAbandon(m(s)))).toEqual([true, true, true, true]);
    expect((['RUNNING', 'DONE', 'ABANDONED'] as const).map(s => canAbandon(m(s)))).toEqual([false, false, false]);
  });
  it('retry: a stopped merge only', () => {
    expect((['FAILED', 'PARTLY_DONE'] as const).map(s => canRetry(m(s)))).toEqual([true, true]);
    expect((['PENDING', 'RUNNING', 'WAITING', 'DONE', 'ABANDONED'] as const).map(s => canRetry(m(s)))).toEqual([false, false, false, false, false]);
  });
  it('the abandon confirm says what is left behind', () => {
    expect(abandonText(m('PENDING'))).toBe('Stop merging Ben Example into Ada Example? Both stay as they are now, and nothing more is done. Details already changed on Ada Example stay.');
    expect(abandonText(m('PARTLY_DONE', true))).toBe('Stop merging Ben Example into Ada Example? SRP has already been partly changed and is left part-way: fix it by hand in SRP. Nothing more is done here.');
  });
});

describe('by hand in SRP (step 4)', () => {
  const m = (over: Partial<PersonMerge> = {}): PersonMerge => ({
    id: 'm1', keepId: 'k', removeId: 'r', keepName: 'Ada Example', removeName: 'Ben Example', status: 'WAITING',
    code: 'WAITING_FOR_SRP_BY_HAND', message: null, steps: [], srpChanged: true, requestedAt: '2026-12-06T10:00:00Z', finishedAt: null,
    byHandItems: [], byHandCheckedAt: null, ...over,
  });
  it('check again only while waiting by hand', () => {
    expect(canRecheck(m())).toBe(true);
    expect(canRecheck(m({ code: 'SRP_CANNOT_TAKE_YET' }))).toBe(false);
    expect(canRecheck(m({ status: 'RUNNING', code: 'WAITING_FOR_SRP_BY_HAND' }))).toBe(false);
  });
  it('waiting for SRP after a check', () => {
    expect(mergeStatusText(m({ code: 'WAITING_FOR_SRP' }))).toBe('Checking with SRP…');
  });
  it('when SRP last checked', () => {
    const now = new Date('2026-12-06T10:30:00Z');
    expect(checkedText(m(), now)).toBe('SRP has not checked yet. Do the things below in SRP, then press Done — check again.');
    expect(checkedText(m({ byHandCheckedAt: '2026-12-06T10:21:00Z' }), now)).toBe('SRP last checked 9 min ago and still found these.');
  });
  it('an item with its activity', () => {
    const activity = { id: 'a1', activityType: 'cc' as const, title: 'Grade 2, Westbrook', placeName: 'Maple Court', localityName: 'Westbrook' };
    expect(byHandLines({ kind: 'COMPLETED_FACILITATOR', activity, studyItemTitle: 'Grade 1', message: 'Change the facilitator in SRP.' }))
      .toEqual(['Change the facilitator in SRP.', 'Grade 1, Westbrook']);
    expect(byHandLines({ kind: 'SRP_STILL_LINKS', activity: null, studyItemTitle: null, message: 'SRP still links this person: 1 grade or book entry.' }))
      .toEqual(['SRP still links this person: 1 grade or book entry.']);
  });
});

describe("registration and Bahá'í ID (#379)", () => {
  const r = (field: string, keepValue: unknown, removeValue: unknown, suggested: 'KEEP' | 'REMOVE' = 'KEEP', differs = true): MergeField =>
    ({ field, keepValue, removeValue, suggested, sentToSrp: false, differs });
  const reg = (date: string | null) => ({ registered: true, date });

  it('names them and shows their values', () => {
    expect(fieldLabel('registration')).toBe('Registration');
    expect(fieldLabel('bahaiId')).toBe("Bahá'í ID");
    expect(mergeValueText('registration', reg('2001-02-03'))).toBe('Registered 2001-02-03');
    expect(mergeValueText('registration', reg(null))).toBe('Registered, no date');
    expect(mergeValueText('registration', { registered: false, date: null })).toBe('Not registered');
    expect(mergeValueText('registration', null)).toBe('Not registered');
    expect(mergeValueText('bahaiId', 'X-100')).toBe('X-100');
    expect(mergeValueText('bahaiId', null)).toBe('—');
  });

  it('offers Keep, and Remove when they differ; never typing', () => {
    expect(choicesFor(r('registration', null, reg('2001-02-03')))).toEqual(['KEEP', 'REMOVE']);
    expect(choicesFor(r('bahaiId', 'X-100', null))).toEqual(['KEEP', 'REMOVE']);
    expect(choicesFor(r('bahaiId', 'X-100', 'X-100', 'KEEP', false))).toEqual(['KEEP']);
    expect(defaultChoices([r('registration', null, reg('2001-02-03'), 'REMOVE')])).toEqual({ registration: 'REMOVE' });
  });

  it("sends the removed person's value only where it was chosen, and nothing when all are kept", () => {
    const records = [r('registration', null, reg('2001-02-03')), r('bahaiId', 'X-100', null)];
    expect(keeperRecords(records, { registration: 'KEEP', bahaiId: 'KEEP' })).toBeNull();
    expect(keeperRecords(records, {})).toBeNull();
    expect(keeperRecords(records, { registration: 'REMOVE', bahaiId: 'KEEP' })).toEqual({ registration: reg('2001-02-03') });
    // Not recorded on the person removed: choosing it clears the keeper's.
    expect(keeperRecords(records, { registration: 'KEEP', bahaiId: 'REMOVE' })).toEqual({ bahaiId: null });
  });

  it('ignores a Remove that is not offered (the same in both)', () => {
    expect(keeperRecords([r('bahaiId', 'X-100', 'X-100', 'KEEP', false)], { bahaiId: 'REMOVE' })).toBeNull();
  });
});

describe('stepText', () => {
  it('names each step', () => {
    expect(['UNARCHIVE', 'KEEPER_DETAILS', 'ROSTER_MOVE', 'HOUSEHOLD', 'BY_HAND', 'SRP_DELETE', 'LOCAL_MOVE', 'KEEPER_RECORDS', 'OTHER'].map(stepText)).toEqual([
      'Unarchive the person removed, in SRP and here', 'Update the details of the person kept', 'Move an activity entry', 'Take the person removed out of their household',
      'Wait for the things to do by hand in SRP', 'Delete the person removed in SRP', 'Move the rest here and delete the person removed',
      "Set the registration and Bahá'í ID of the person kept in SRP", 'OTHER',
    ]);
  });
});

describe('activities out of reach (Q150 C)', () => {
  const p = (over: Partial<MergePreview> = {}): MergePreview => ({
    keepId: 'k', removeId: 'r', fields: [], activities: [], household: { outcome: 'NONE', householdId: null, message: null },
    localData: { roles: 0, cautions: 0, contacts: 0, linkedContacts: 0, items: 0, itemsBothHave: 0, spaceRecords: 0, login: false },
    byHand: [], blockers: [], srpActivities: null, outOfReach: [], books: [], records: [], token: 't', ...over,
  });
  const checking = { status: 'PENDING' as const, requestedAt: '2026-12-07T10:00:00Z', startedAt: null, checkedAt: null, error: null };
  const notChecked = { code: 'SRP_ACTIVITIES_NOT_CHECKED', message: "Checking SRP for this person's activities…" };

  it('asks SRP only for someone in SRP whose activities are not checked yet', () => {
    expect(needsSrpCheck(p({ srpActivities: checking, blockers: [notChecked] }))).toBe(true);
    // Before any check srpActivities is null; the blocker alone says one is needed (cluster-notebook #339 in local-test).
    expect(needsSrpCheck(p({ srpActivities: null, blockers: [notChecked] }))).toBe(true);
    expect(needsSrpCheck(p({ srpActivities: null, blockers: [] }))).toBe(false);
    expect(needsSrpCheck(p({ srpActivities: { ...checking, status: 'DONE' }, blockers: [] }))).toBe(false);
  });

  it('a failed check can be asked again', () => {
    expect(srpCheckFailed(p({ srpActivities: { ...checking, status: 'FAILED' }, blockers: [notChecked] }))).toBe(true);
    expect(srpCheckFailed(p({ srpActivities: checking, blockers: [notChecked] }))).toBe(false);
  });

  it('lists each activity as SRP gives it, not read here', () => {
    expect(outOfReachLines([{ type: 'sc', locality: 'Eastfield', items: [
      { title: 'Book 1', role: 'FACILITATOR', completed: true, startDate: '2023-01-10', completedDate: '2023-04-02' },
      { title: 'Book 2', role: 'PARTICIPANT', completed: false, startDate: '2023-05-01', completedDate: null },
    ] }])).toEqual([[
      'Book 1, study circle, Eastfield (not read here), facilitator, completed Apr 2023',
      'Book 2, study circle, Eastfield (not read here), started May 2023',
    ]]);
    expect(outOfReachLines([{ type: 'cc', locality: null, items: [] }])).toEqual([["Children's class, (not read here)"]]);
  });
});

const mbook = (over: Partial<MergeBook> = {}): MergeBook => ({
  activityType: 'study_circle', studyItem: 'Book 1', title: 'Book 1: Reflections on the Life of the Spirit', role: 'participant',
  completedDate: '2021-05-30', copied: true, byHandReason: null, ...over,
});

describe('Books and Courses in the merge preview', () => {
  it('sums up what is copied and what is left by hand', () => {
    expect(booksSummary([])).toBeNull();
    expect(booksSummary([mbook(), mbook(), mbook({ copied: false, byHandReason: 'SRP marks it repeating' })]))
      .toBe('Books and Courses records: 2 will be copied to the person kept; 1 to do by hand.');
    expect(booksSummary([mbook()])).toBe('Books and Courses records: 1 will be copied to the person kept.');
    expect(booksSummary([mbook({ copied: false, byHandReason: 'x' })])).toBe('Books and Courses records: 1 to do by hand.');
  });
  it('gives each record its line, its long title and, when not copied, why', () => {
    expect(bookLines([
      mbook(),
      mbook({ activityType: 'children_class', studyItem: 'Grade 1', title: null, role: 'facilitator', completedDate: null, copied: false,
        byHandReason: 'the merge does not copy Books and Courses records yet' }),
    ])).toEqual([
      { key: 'study_circle:Book 1:participant:0', line: 'Book 1, study circle, completed May 2021', title: 'Book 1: Reflections on the Life of the Spirit', outcome: 'Copied to the person kept', byHand: false },
      { key: 'children_class:Grade 1:facilitator:1', line: "Grade 1, children's class, facilitator", title: null, outcome: 'By hand in SRP: the merge does not copy Books and Courses records yet', byHand: true },
    ]);
  });
  it('says "By hand in SRP" alone when no reason is given', () => {
    expect(bookLines([mbook({ copied: false, byHandReason: null })])[0].outcome).toBe('By hand in SRP');
  });
});

describe('removeCandidates (#364)', () => {
  const person = (id: string, archivedAt: string | null, archivedIn: 'HERE' | 'SRP' | null) =>
    ({ individual: { id, archivedAt, archivedIn } }) as unknown as AdminPerson;
  it('with archived people included, keeps the active and those archived in SRP; drops those archived only here', () => {
    const out = removeCandidates([person('a', null, null), person('b', '2026-12-01T00:00:00Z', 'SRP'), person('c', '2026-12-01T00:00:00Z', 'HERE')]);
    expect(out.map(p => p.individual.id)).toEqual(['a', 'b']);
  });
});

describe('unarchiveFirstNote (#364)', () => {
  it('one line when the merge would unarchive the person removed first, else nothing', () => {
    expect(unarchiveFirstNote({ unarchivesFirst: true } as MergePreview)).toBe("They'll be unarchived in SRP first, then merged.");
    expect(unarchiveFirstNote({ unarchivesFirst: false } as MergePreview)).toBeNull();
    expect(unarchiveFirstNote({} as MergePreview)).toBeNull();
  });
});
