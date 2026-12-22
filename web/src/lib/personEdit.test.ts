import { describe, expect, it } from 'vitest';
import { birthdateAgain } from './personEdit';
import { HELD_TEXT } from './people';
import {
  CODE_FIELD, CONTACT_NAME_MAX, sentRow, CONTACT_VALUE_MAX, SaveError, itemSyncNote, ageText, emptyContact, validateContacts, askToDiscard, diffForm, hostChoice, fieldSyncNote, hasChanges, isPending, saveAnswerError, saveFailureMessage, goAheadWithCreate, splitName, srpText, toForm, validateForm,
  type PersonFieldSync, type PersonForm, type PersonFormSource, type PersonItem,
} from './personEdit';

const source = (over: Partial<PersonFormSource> = {}): PersonFormSource => ({
  firstName: 'Ada', familyName: 'Example', sex: 'FEMALE', birthdate: '1990-04-02', birthdateIsEstimated: false,
  address: '4 Elm St', phones: ['919-555-0100'], emails: ['ada@example.com'], devotionalHost: null, ...over,
});
const TODAY = '2026-11-29';
const form = (over: Partial<PersonForm> = {}): PersonForm => ({ ...toForm(source(), TODAY), ...over });

describe('toForm', () => {
  it('turns missing values into empty inputs', () => {
    const f = toForm(source({ firstName: null, familyName: null, sex: null, birthdate: null, birthdateIsEstimated: null, address: null, phones: [], emails: [] }), TODAY);
    expect(f).toEqual({
      firstName: '', familyName: '', sex: '', ageMode: 'age', birthdate: '', estAge: '',
      address: '', phones: [], emails: [], devotionalHost: null, items: {}, contacts: [],
    });
  });
  // Owner (2026-12-12): exact birthdate or estimated age only; no estimated birth year anywhere.
  it('shows an estimated birthdate as the estimated age it works out to', () => {
    const f = toForm(source({ birthdate: '1990-01-01', birthdateIsEstimated: true }), TODAY);
    expect(f).toMatchObject({ ageMode: 'age', estAge: '36', birthdate: '' });
    expect(f).not.toHaveProperty('birthYear');
  });
  it('shows 1 January as a full date when it is not known to be estimated', () => {
    expect(toForm(source({ birthdate: '1990-01-01', birthdateIsEstimated: false }))).toMatchObject({ ageMode: 'birthdate', birthdate: '1990-01-01' });
    expect(toForm(source({ birthdate: '1990-01-01', birthdateIsEstimated: null }))).toMatchObject({ ageMode: 'birthdate', birthdate: '1990-01-01' });
  });
});

// #486: SRP holds two birthdates for the person; sending the date again, even the same one, is the correction.
describe('sending the birthdate again', () => {
  const REFUSED = [{ field: 'PHONES', status: 'REFUSED', code: 'BIRTHDATE_MISMATCH', requestedAt: 'x' }] as PersonFieldSync[];
  const refusedMove = (who: string | null) => ({ status: 'refused' as const, code: 'BIRTHDATE_MISMATCH', birthdatePerson: who ? { id: who } : null });
  it('an unchanged date goes only when asked to', () => {
    expect(diffForm(form(), form(), TODAY, true)).toEqual({ birthdate: '1990-04-02' });
    expect(diffForm(form(), form({ address: '5 Elm St' }), TODAY, true)).toEqual({ birthdate: '1990-04-02', address: '5 Elm St' });
    expect(diffForm(form(), form(), TODAY)).toEqual({});
    expect(hasChanges(form(), form(), TODAY, true)).toBe(true);
    expect(hasChanges(form(), form(), TODAY)).toBe(false);
  });
  // Confirmed with cluster-notebook 2026-12-19: the same estimated year is a correction too.
  it('an unchanged estimated age goes as its year', () => {
    const about = toForm(source({ birthdate: '1990-01-01', birthdateIsEstimated: true }), TODAY);
    expect(diffForm(about, about, TODAY, true)).toEqual({ estimatedBirthYear: 1990 });
  });
  it('a changed date goes as changed, and none is never sent', () => {
    expect(diffForm(form(), form({ birthdate: '1991-04-02' }), TODAY, true)).toEqual({ birthdate: '1991-04-02' });
    expect(diffForm(form({ birthdate: '' }), form({ birthdate: '' }), TODAY, true)).toEqual({});
  });
  it('is offered to the person with the problem only', () => {
    expect(birthdateAgain({ id: 'p1', placeSync: null }, REFUSED)).toBe(true);
    expect(birthdateAgain({ id: 'p1', placeSync: refusedMove('p1') }, [])).toBe(true);
    expect(birthdateAgain({ id: 'p1', placeSync: refusedMove('p2') }, [])).toBe(false);
    expect(birthdateAgain({ id: 'p1', placeSync: refusedMove(null) }, [])).toBe(false);
    expect(birthdateAgain({ id: 'p1', placeSync: null }, [{ ...REFUSED[0], code: 'INVALID_VALUE' }])).toBe(false);
  });
  it('the refused field says what to do', () => {
    expect(fieldSyncNote(REFUSED[0], null)).toEqual({ tone: 'error', text: 'SRP holds two different birthdates for them. Check the birthdate and enter it again, then make this change again.' });
  });
});

describe('diffForm', () => {
  it('sends nothing for an unchanged form', () => {
    expect(diffForm(form(), form())).toEqual({});
  });
  it('trims the first name', () => {
    expect(diffForm(form(), form({ firstName: ' Adah ' }))).toEqual({ firstName: 'Adah' });
    expect(diffForm(form(), form({ firstName: ' Ada ' }))).toEqual({});
  });
  it('clears an emptied family name', () => {
    expect(diffForm(form(), form({ familyName: '  ' }))).toEqual({ familyName: null });
  });
  it('cleans phone lists and keeps their order', () => {
    expect(diffForm(form({ phones: [] }), form({ phones: ['919-555-0100', ' ', ' 919-555-0100'] }))).toEqual({ phones: ['919-555-0100'] });
    expect(diffForm(form({ phones: ['b', 'a'] }), form({ phones: ['b', 'a'] }))).toEqual({});
    expect(diffForm(form({ phones: ['b', 'a'] }), form({ phones: ['b', 'a', 'b'] }))).toEqual({});
  });
  it('sends an empty list when the only email is removed', () => {
    expect(diffForm(form(), form({ emails: [] }))).toEqual({ emails: [] });
  });
  it('never resends or shifts an estimated year on record when other fields are saved', () => {
    const before = toForm(source({ birthdate: '1990-01-01', birthdateIsEstimated: true }), TODAY);
    expect(diffForm(before, { ...before, address: '5 Elm St' }, TODAY)).toEqual({ address: '5 Elm St' });
    expect(diffForm(before, { ...before }, TODAY)).toEqual({});
  });
  it('sends a changed estimated age as this year minus the age (#288)', () => {
    const before = toForm(source({ birthdate: '1990-01-01', birthdateIsEstimated: true }), TODAY);
    expect(diffForm(before, { ...before, estAge: '30' }, TODAY)).toEqual({ estimatedBirthYear: 1996 });
    expect(diffForm(before, { ...before, ageMode: 'birthdate', birthdate: '1990-04-02' }, TODAY)).toEqual({ birthdate: '1990-04-02' });
    // A bad age is never sent (validateForm stops the save).
    expect(diffForm(before, { ...before, estAge: '130' }, TODAY)).toEqual({});
  });
  it('clears the address and the devotional host', () => {
    expect(diffForm(form(), form({ address: '' }))).toEqual({ address: null });
    expect(diffForm(form({ devotionalHost: 'HOST' }), form({ devotionalHost: null }))).toEqual({ devotionalHost: null });
  });
});

describe('validateForm', () => {
  const v = (after: Partial<PersonForm>, inSrp = true, before: Partial<PersonForm> = {}) =>
    validateForm(form(after), form(before), { inSrp, today: TODAY });

  it('accepts a complete form', () => {
    expect(v({})).toEqual({});
  });
  // #173: an old value already on record that the checks reject must not block saving other changes.
  it('lets an unchanged birthdate or estimated age on record through, but still checks one that was changed', () => {
    const old = { ageMode: 'birthdate' as const, birthdate: '1890-05-01' };
    expect(v({ ...old, address: '12 Example Lane' }, true, old)).toEqual({});
    expect(v({ ...old, birthdate: '1891-05-01' }, true, old)).toEqual({ birthdate: 'Check the year' });
    // An estimated year 146 years back opens as age 146, past the 120 limit; left alone, it doesn't block the save.
    const oldAge = { ageMode: 'age' as const, birthdate: '', estAge: '146' };
    expect(v({ ...oldAge, address: '12 Example Lane' }, true, oldAge)).toEqual({});
  });
  it('needs a first name', () => {
    expect(v({ firstName: ' ' })).toEqual({ firstName: 'Enter a first name' });
  });
  it('needs sex for someone in SRP, or once it was set', () => {
    expect(v({ sex: '' })).toEqual({ sex: 'Choose one' });
    expect(v({ sex: '' }, false, { sex: '' })).toEqual({});
    expect(v({ sex: '' }, false)).toEqual({ sex: 'Choose one' });
  });
  it('needs an age for someone in SRP, or once it was set', () => {
    const none = { ageMode: 'birthdate' as const, birthdate: '' };
    expect(v(none)).toEqual({ birthdate: 'Enter a birthdate or an estimated age.' });
    expect(v(none, false, none)).toEqual({});
    expect(v({ ageMode: 'age', birthdate: '', estAge: '' }, false)).toEqual({ estAge: 'Enter a birthdate or an estimated age.' });
  });
  it('checks the birthdate', () => {
    expect(v({ birthdate: '2027-01-01' })).toEqual({ birthdate: "Birthdate can't be in the future" });
    expect(v({ birthdate: '1900-01-01' })).toEqual({ birthdate: 'Check the year' });
  });
  it('checks the estimated age (#288)', () => {
    for (const estAge of ['-1', '121', '7.5', 'ten']) {
      expect(v({ ageMode: 'age', estAge })).toEqual({ estAge: 'Enter an age from 0 to 120.' });
    }
    expect(v({ ageMode: 'age', estAge: '0' })).toEqual({});
    expect(v({ ageMode: 'age', estAge: '120' })).toEqual({});
    expect(v({ ageMode: 'age', estAge: '' })).toEqual({ estAge: 'Enter a birthdate or an estimated age.' });
  });
  it('keeps the address of someone in SRP', () => {
    expect(v({ address: '  ' })).toEqual({ address: 'Enter an address' });
    expect(v({ address: '' }, false)).toEqual({});
  });
  it('lets someone in SRP with no address be saved without one', () => {
    expect(v({ address: '' }, true, { address: '' })).toEqual({});
  });
});

describe('splitName', () => {
  it('splits on the last space', () => {
    expect(splitName('Ada Example')).toEqual({ firstName: 'Ada', familyName: 'Example' });
    expect(splitName(' Ada Mae  Example ')).toEqual({ firstName: 'Ada Mae', familyName: 'Example' });
  });
  it('offers nothing for a single word', () => {
    expect(splitName('Ada')).toBeNull();
    expect(splitName('  ')).toBeNull();
  });
});

describe('srpText', () => {
  const srp = source({ address: null, phones: ['919-555-0100', '919-555-0101'], devotionalHost: 'CO_HOST' });
  it('words what SRP has for each field', () => {
    expect(srpText('FIRST_NAME', srp)).toBe('Ada');
    expect(srpText('SEX', srp)).toBe('Female');
    expect(srpText('BIRTHDATE', srp)).toBe('1990-04-02');
    expect(srpText('BIRTHDATE', { ...srp, birthdate: '1990-01-01', birthdateIsEstimated: true })).toBe('about 1990');
    expect(srpText('PHONES', srp)).toBe('919-555-0100, 919-555-0101');
    expect(srpText('DEVOTIONAL_HOST', srp)).toBe('Yes');
  });
  it('says when SRP has nothing', () => {
    expect(srpText('ADDRESS', srp)).toBe('nothing recorded');
    expect(srpText('EMAILS', { ...srp, emails: [] })).toBe('nothing recorded');
    expect(srpText('DEVOTIONAL_HOST', { ...srp, devotionalHost: null })).toBe('No');
    expect(srpText('ADDRESS', null)).toBe('nothing recorded');
  });
});

describe('fieldSyncNote', () => {
  const sync = (status: PersonFieldSync['status'], code: string | null = null): PersonFieldSync =>
    ({ field: 'ADDRESS', status, code, requestedAt: '2026-11-29T10:00:00Z' });

  it('says nothing for a field sent cleanly or a person only in this app', () => {
    expect(fieldSyncNote(undefined, null)).toBeNull();
    expect(fieldSyncNote(sync('NOT_IN_SRP'), null)).toBeNull();
  });
  it('words each sending state', () => {
    expect(fieldSyncNote(sync('ON_ITS_WAY'), null)).toEqual({ tone: 'wait', text: 'On its way to SRP' });
    expect(fieldSyncNote(sync('NOT_SENT_YET', 'SRP_CANNOT_TAKE_YET'), null)).toEqual({ tone: 'wait', text: 'On its way to SRP' });
    expect(fieldSyncNote(sync('HELD', 'HOUSEHOLD_DIFFERS_IN_SRP'), null)).toEqual({ tone: 'error', text: HELD_TEXT });
    expect(fieldSyncNote(sync('FAILED'), null)).toEqual({ tone: 'error', text: "Couldn't be sent to SRP. Edit it again to retry." });
  });
  it('shows what SRP kept after a conflict', () => {
    expect(fieldSyncNote(sync('CONFLICT', 'SRP_CONFLICT'), '4 Elm St')).toEqual({ tone: 'error', text: 'SRP has: 4 Elm St. Your change was not sent.' });
  });
  it("words srp-client's refusals and an unconfirmed send", () => {
    expect(fieldSyncNote(sync('REFUSED', 'INVALID_VALUE'), null)).toEqual({ tone: 'error', text: "SRP won't accept this value" });
    expect(fieldSyncNote(sync('REFUSED', 'OUTSIDE_WRITABLE_SCOPE'), null)).toEqual({ tone: 'error', text: "SRP doesn't let us change this person" });
    expect(fieldSyncNote(sync('REFUSED', 'NOT_IN_SRP_RECORDS'), null)).toEqual({ tone: 'error', text: "SRP doesn't have this person" });
    expect(fieldSyncNote(sync('REFUSED', 'HOUSEHOLD_MEMBER_ADDRESS'), null)).toEqual({ tone: 'error', text: 'SRP refused this change' });
    expect(fieldSyncNote(sync('REFUSED', 'SRP_E42'), null)).toEqual({ tone: 'error', text: 'SRP refused this change' });
    expect(fieldSyncNote(sync('FAILED', 'OUTCOME_UNKNOWN'), null)).toEqual({ tone: 'error', text: 'Not sure SRP took this. Check after the next update.' });
  });
  it('never shows a raw refusal code', () => {
    expect(fieldSyncNote(sync('REFUSED', 'SOME_NEW_CODE'), null)).toEqual({ tone: 'error', text: 'SRP refused this change' });
  });
});

// Add person (coordinator's review of #406): an answer lost after a create may have made them; a second Save would make
// a second person, so it isn't "harmless", and the next Save asks first.
describe('create: an unconfirmed save', () => {
  it('never says saving again is harmless', () => {
    const m = saveFailureMessage(new SaveError('unconfirmed'), { create: true });
    expect(m).toBe("Couldn't confirm the save. They may already be added: check the list under the name.");
    expect(m).not.toContain('harmless');
  });
  it('the next Save asks; otherwise it just goes', () => {
    const asked: string[] = [];
    const ask = (q: string) => { asked.push(q); return false; };
    expect(goAheadWithCreate(true, ask)).toBe(false);
    expect(asked).toEqual(['Add them again?']);
    expect(goAheadWithCreate(false, ask)).toBe(true);
    expect(asked.length).toBe(1);
  });
});

describe('saveFailureMessage', () => {
  it('says nothing was saved only when nothing was sent', () => {
    expect(saveFailureMessage(new SaveError('offline'))).toBe('No connection. Nothing was saved.');
    expect(saveFailureMessage(new SaveError('unconfirmed'))).toBe("Couldn't confirm the save. Try again; saving the same change twice is harmless.");
  });
  it("passes on the server's words for a refusal", () => {
    expect(saveFailureMessage(new SaveError('refused', 'Enter an address.', 'ADDRESS_REQUIRED'))).toBe('Enter an address.');
    expect(saveFailureMessage(new SaveError('refused'))).toBe("Couldn't save.");
  });
  it('knows which field a refusal belongs to', () => {
    expect(CODE_FIELD.ADDRESS_REQUIRED).toBe('address');
    expect(CODE_FIELD.FIRST_NAME_REQUIRED).toBe('firstName');
    expect(CODE_FIELD.SEX_REQUIRED).toBe('sex');
    expect(CODE_FIELD.BAD_PHONE).toBe('phones');
    expect(CODE_FIELD.FORBIDDEN).toBeUndefined();
  });
});

describe('saveAnswerError', () => {
  it('accepts an answer with the details', () => {
    expect(saveAnswerError(200, { details: { canEdit: true } })).toBeNull();
  });
  it('treats a lost or failed answer after sending as unconfirmed', () => {
    expect(saveAnswerError(200, null)?.kind).toBe('unconfirmed');
    expect(saveAnswerError(502, { error: 'fetch failed' })?.kind).toBe('unconfirmed');
    expect(saveAnswerError(504, null)?.kind).toBe('unconfirmed');
  });
  it('passes on a refusal with its words and code', () => {
    const e = saveAnswerError(409, { error: "This household's last change hasn't reached SRP yet.", code: 'HOUSEHOLD_CHANGE_PENDING' });
    expect(e).toMatchObject({ kind: 'refused', message: "This household's last change hasn't reached SRP yet.", code: 'HOUSEHOLD_CHANGE_PENDING' });
    expect(saveAnswerError(400, { error: 'Unknown field: nickname' })).toMatchObject({ kind: 'refused', message: 'Unknown field: nickname' });
    expect(saveAnswerError(403, { error: "You can't edit this person." })?.kind).toBe('refused');
    expect(saveAnswerError(502, { error: 'x', code: 'SOMETHING_NEW' })?.kind).toBe('refused');
  });
});

describe('saveAnswerError index (#547)', () => {
  it("keeps the refused phone's index", () => {
    expect(saveAnswerError(400, { error: 'Only digits', code: 'BAD_PHONE', index: 2 })).toMatchObject({ kind: 'refused', code: 'BAD_PHONE', index: 2 });
    expect(saveAnswerError(400, { error: 'x', code: 'BAD_PHONE' })?.index).toBeUndefined();
  });
});

// The save sends phones trimmed, without blanks or repeats; the refusal's index is in that list.
describe('sentRow (#547)', () => {
  it('finds the row the person typed the sent value in', () => {
    expect(sentRow(['919-555-0100', '555*0142'], 1)).toBe(1);
    expect(sentRow(['', ' 919-555-0100 ', '919-555-0100', '  ', '555*0142'], 1)).toBe(4);
    expect(sentRow(['919-555-0100'], 3)).toBe(-1);
  });
});

describe('hasChanges', () => {
  it('counts a change a save would send', () => {
    expect(hasChanges(form(), form())).toBe(false);
    expect(hasChanges(form(), form({ phones: ['919-555-0100', '919-555-0101'] }))).toBe(true);
  });
  it('counts emptying sex or the age, so Save can explain why it is needed', () => {
    expect(hasChanges(form(), form({ sex: '' }))).toBe(true);
    expect(hasChanges(form(), form({ birthdate: '' }))).toBe(true);
    expect(hasChanges(form(), form({ ageMode: 'age', estAge: '' }))).toBe(true);
    // A bad estimated age sends nothing, but Save is offered so the range message can show (#288).
    expect(hasChanges(form(), form({ ageMode: 'age', estAge: '130' }), '2026-12-04')).toBe(true);
    expect(hasChanges(form({ sex: '' }), form({ sex: '' }))).toBe(false);
  });
});

describe('isPending', () => {
  const sync = (status: PersonFieldSync['status']): PersonFieldSync => ({ field: 'PHONES', status, code: null, requestedAt: '2026-11-29T10:00:00Z' });
  it('is true while any field shows the pending mark', () => {
    expect(isPending([])).toBe(false);
    expect(isPending([sync('ON_ITS_WAY')])).toBe(true);
    expect(isPending([sync('NOT_SENT_YET')])).toBe(true);
    expect(isPending([sync('CONFLICT'), sync('REFUSED'), sync('HELD'), sync('FAILED'), sync('NOT_IN_SRP')])).toBe(false);
  });
});

describe('hostChoice (Hosts devotionals: yes/no, owner 2026-11-30)', () => {
  const coHost = form({ devotionalHost: 'CO_HOST' });
  it('a Co-host shows as yes and, left alone, sends nothing', () => {
    expect(coHost.devotionalHost !== null).toBe(true);
    expect(diffForm(coHost, { ...coHost, devotionalHost: hostChoice(true, coHost.devotionalHost) })).toEqual({});
  });
  it('no, then yes again, on a Co-host still sends nothing', () => {
    const off = { ...coHost, devotionalHost: hostChoice(false, coHost.devotionalHost) };
    expect(diffForm(coHost, { ...off, devotionalHost: hostChoice(true, coHost.devotionalHost) })).toEqual({});
  });
  it('no to yes sends HOST', () => {
    const none = form({ devotionalHost: null });
    expect(diffForm(none, { ...none, devotionalHost: hostChoice(true, none.devotionalHost) })).toEqual({ devotionalHost: 'HOST' });
  });
  it('yes to no clears it', () => {
    expect(diffForm(coHost, { ...coHost, devotionalHost: hostChoice(false, coHost.devotionalHost) })).toEqual({ devotionalHost: null });
    const host = form({ devotionalHost: 'HOST' });
    expect(diffForm(host, { ...host, devotionalHost: hostChoice(false, host.devotionalHost) })).toEqual({ devotionalHost: null });
  });
});

describe('ageText (shown, never sent)', () => {
  const at = (over: Partial<PersonForm>) => ageText(form(over), '2026-11-29');
  it('a birthdate gives the age in whole years', () => {
    expect(at({ ageMode: 'birthdate', birthdate: '1990-04-02' })).toBe('Age 36');
  });
  it("counts a year only once this year's birthday is reached", () => {
    expect(at({ ageMode: 'birthdate', birthdate: '1990-11-30' })).toBe('Age 35');
    expect(at({ ageMode: 'birthdate', birthdate: '1990-11-29' })).toBe('Age 36');
    expect(at({ ageMode: 'birthdate', birthdate: '2026-01-15' })).toBe('Age 0');
  });
  it('an estimated age shows the year it works out to (#288)', () => {
    expect(at({ ageMode: 'age', estAge: '30' })).toBe('→ born about 1996');
    expect(at({ ageMode: 'age', estAge: '' })).toBeNull();
    expect(at({ ageMode: 'age', estAge: '130' })).toBeNull();
  });
  it('nothing for an empty, unfinished, unreadable or future date', () => {
    expect(at({ ageMode: 'birthdate', birthdate: '' })).toBeNull();
    expect(at({ ageMode: 'birthdate', birthdate: '2027-01-01' })).toBeNull();
    expect(at({ ageMode: 'birthdate', birthdate: '1990-02-30x' })).toBeNull();
  });
});

describe('askToDiscard (#173)', () => {
  const before = form({ address: '10 Example Lane' });
  const typed = form({ address: '12 Example Lane' });
  it('asks when there are unsaved changes', () => {
    expect(askToDiscard(before, typed, null)).toBe(true);
    expect(askToDiscard(before, before, null)).toBe(false);
  });
  it('after an unconfirmed save, the re-read decides: no question if the change went through', () => {
    expect(askToDiscard(before, typed, typed)).toBe(false);
    expect(askToDiscard(before, typed, before)).toBe(true);
  });
});

// Comment items (stage 2a, cluster-notebook #177). Made-up definitions.
const item = (over: Partial<PersonItem> = {}): PersonItem => ({
  definitionId: 'd1', name: 'School', kind: 'VALUE', value: null, values: [], options: [], canEdit: true, ...over,
});
const withItems = (items: PersonItem[]) => toForm({ ...source(), items });

describe('items in the form', () => {
  it('keeps only items the viewer may edit, with their values', () => {
    const f = withItems([
      item({ definitionId: 'v', value: 'Example School' }),
      item({ definitionId: 'm', kind: 'MARKER', value: 'true' }),
      item({ definitionId: 'c', kind: 'CHOICE', value: null, options: [{ key: 'a', label: 'A' }] }),
      item({ definitionId: 'p', kind: 'PROGRAMS', value: null, values: ['x'], options: [{ key: 'x', label: 'X' }] }),
      item({ definitionId: 'ro', value: 'kept', canEdit: false }),
    ]);
    expect(f.items).toEqual({
      v: { kind: 'VALUE', value: 'Example School', values: [] },
      m: { kind: 'MARKER', value: 'true', values: [] },
      c: { kind: 'CHOICE', value: '', values: [] },
      p: { kind: 'PROGRAMS', value: '', values: ['x'] },
    });
  });
  it('treats missing values from the server as empty', () => {
    const f = withItems([item({ kind: 'PROGRAMS', values: null as unknown as string[] })]);
    expect(f.items.d1).toEqual({ kind: 'PROGRAMS', value: '', values: [] });
  });
});

describe('diffForm with items', () => {
  const base = withItems([
    item({ definitionId: 'v', value: 'Example School' }),
    item({ definitionId: 'm', kind: 'MARKER', value: null }),
    item({ definitionId: 'p', kind: 'PROGRAMS', values: ['x', 'y'] }),
  ]);
  const edit = (id: string, over: Partial<PersonForm['items'][string]>) => ({ ...base, items: { ...base.items, [id]: { ...base.items[id], ...over } } });

  it('sends nothing when no item changed', () => {
    expect(diffForm(base, base)).toEqual({});
  });
  it('sends only the changed item, trimmed', () => {
    expect(diffForm(base, edit('v', { value: ' Other School ' }))).toEqual({ items: [{ definitionId: 'v', value: 'Other School' }] });
    expect(diffForm(base, edit('v', { value: ' Example School ' }))).toEqual({});
  });
  it('clears an emptied value with null', () => {
    expect(diffForm(base, edit('v', { value: '  ' }))).toEqual({ items: [{ definitionId: 'v', value: null }] });
  });
  it('turns a marker on and off', () => {
    const on = edit('m', { value: 'true' });
    expect(diffForm(base, on)).toEqual({ items: [{ definitionId: 'm', value: 'true' }] });
    expect(diffForm(on, base)).toEqual({ items: [{ definitionId: 'm', value: null }] });
  });
  it('compares programs as a set and clears an empty list with null', () => {
    expect(diffForm(base, edit('p', { values: ['y', 'x'] }))).toEqual({});
    expect(diffForm(base, edit('p', { values: ['x'] }))).toEqual({ items: [{ definitionId: 'p', values: ['x'] }] });
    expect(diffForm(base, edit('p', { values: [] }))).toEqual({ items: [{ definitionId: 'p', values: null }] });
  });
  it('counts an item change as a change to save', () => {
    expect(hasChanges(base, edit('v', { value: 'Other School' }))).toBe(true);
  });
  it('sends new options typed in a tag picker with the chosen keys, trimmed and without repeats (ignoring case)', () => {
    expect(diffForm(base, edit('p', { newOptions: [' Tagalog ', 'tagalog', '  '] })))
      .toEqual({ items: [{ definitionId: 'p', values: ['x', 'y'], newOptions: ['Tagalog'] }] });
    expect(diffForm(base, edit('p', { values: [], newOptions: ['Tagalog'] })))
      .toEqual({ items: [{ definitionId: 'p', values: [], newOptions: ['Tagalog'] }] });
    expect(diffForm(base, edit('p', { newOptions: [] }))).toEqual({});
  });
});

// Entries by year (Summer of Service, cluster-notebook #206). Made-up programs and names.
describe('ENTRIES items', () => {
  const camp = { year: 2025, program: 'p1', name: 'Oak', session: 1, ageCategory: 'YOUTH' as const };
  const team = { year: 2026, program: 'p2', name: null, session: null, ageCategory: null };
  const sos = (entries: PersonItem['entries']) => item({ definitionId: 's', kind: 'ENTRIES', entries, options: [{ key: 'p1', label: 'Camp' }, { key: 'p2', label: 'Team' }] });

  it('reads the entries newest year first, and none as an empty list', () => {
    expect(withItems([sos([camp, team])]).items.s).toEqual({ kind: 'ENTRIES', value: '', values: [], entries: [team, camp] });
    expect(withItems([sos(null)]).items.s.entries).toEqual([]);
  });
  it('sends the whole list in order when it changes, leaving out an age category not chosen', () => {
    const base = withItems([sos([camp])]);
    const added = { ...base, items: { s: { ...base.items.s, entries: [team, camp] } } };
    expect(diffForm(base, base)).toEqual({});
    expect(diffForm(base, added)).toEqual({ items: [{ definitionId: 's', entries: [{ year: 2026, program: 'p2', name: null, session: null }, camp] }] });
  });
  it('clears with an empty list', () => {
    const base = withItems([sos([camp])]);
    expect(diffForm(base, { ...base, items: { s: { ...base.items.s, entries: [] } } })).toEqual({ items: [{ definitionId: 's', entries: [] }] });
  });
});

describe('contacts', () => {
  const mother = { id: 'c1', relationship: 'MOTHER' as const, name: 'Ada Example', phone: '919-555-0100', email: null };
  const withContacts = form({ contacts: toForm(source({ contacts: [mother] })).contacts });

  it('reads contacts into rows, nulls as empty inputs', () => {
    expect(toForm(source({ contacts: [mother] })).contacts).toEqual([{ key: 'c1', id: 'c1', relationship: 'MOTHER', name: 'Ada Example', phone: '919-555-0100', email: '' }]);
    expect(toForm(source()).contacts).toEqual([]);
  });
  it('sends no contacts key when they are unchanged', () => {
    expect(diffForm(withContacts, { ...withContacts, contacts: withContacts.contacts.map(c => ({ ...c, name: ' Ada Example ' })) })).toEqual({});
  });
  it('sends the whole list, trimmed, empty values as null, when one changes', () => {
    const after = { ...withContacts, contacts: [{ ...withContacts.contacts[0], email: ' ada@example.com ' }, { ...emptyContact(), relationship: 'OTHER' as const, name: 'Ben Example' }] };
    expect(diffForm(withContacts, after)).toEqual({ contacts: [
      { id: 'c1', relationship: 'MOTHER', name: 'Ada Example', phone: '919-555-0100', email: 'ada@example.com' },
      { id: null, relationship: 'OTHER', name: 'Ben Example', phone: null, email: null },
    ] });
  });
  it('sends an empty list when the last contact is removed', () => {
    expect(diffForm(withContacts, { ...withContacts, contacts: [] })).toEqual({ contacts: [] });
  });
  it('gives each new row its own key', () => {
    expect(emptyContact().key).not.toBe(emptyContact().key);
  });
  it('drops a new row left empty', () => {
    expect(diffForm(withContacts, { ...withContacts, contacts: [...withContacts.contacts, emptyContact()] })).toEqual({});
    expect(hasChanges(withContacts, { ...withContacts, contacts: [...withContacts.contacts, emptyContact()] })).toBe(false);
    expect(validateContacts([emptyContact()])).toEqual({});
  });
  it('asks for a name, phone or email, and for the relationship', () => {
    expect(validateContacts([{ ...emptyContact(), relationship: 'FATHER' }])).toEqual({ 0: 'Enter a name, phone or email' });
    expect(validateContacts([{ ...withContacts.contacts[0], name: ' ', phone: '' }])).toEqual({ 0: 'Enter a name, phone or email' });
    expect(validateContacts([{ ...emptyContact(), name: 'Ben Example' }])).toEqual({ 0: 'Choose one' });
  });
  it('checks the lengths cluster-notebook allows', () => {
    expect(validateContacts([{ ...emptyContact(), relationship: 'OTHER', name: 'x'.repeat(CONTACT_NAME_MAX + 1) }])).toEqual({ 0: 'Name too long' });
    expect(validateContacts([{ ...emptyContact(), relationship: 'OTHER', phone: '1'.repeat(CONTACT_VALUE_MAX + 1) }])).toEqual({ 0: 'Phone too long' });
    expect(validateContacts([{ ...emptyContact(), relationship: 'OTHER', email: 'x'.repeat(CONTACT_VALUE_MAX + 1) }])).toEqual({ 0: 'Email too long' });
    expect(validateContacts([{ ...emptyContact(), relationship: 'OTHER', name: 'x'.repeat(CONTACT_NAME_MAX) }])).toEqual({});
  });
  it('puts contact refusals under the list', () => {
    for (const code of ['CONTACT_EMPTY', 'CONTACT_NAME_TOO_LONG', 'CONTACT_VALUE_TOO_LONG', 'CONTACT_NOT_FOUND']) expect(CODE_FIELD[code]).toBe('contacts');
  });
});

describe('itemSyncNote (stage 2b)', () => {
  const row = (definitionId: string | null, status: PersonFieldSync['status'], code: string | null = null): PersonFieldSync =>
    ({ field: definitionId ? 'ITEM' : 'ADDRESS', definitionId, status, code, requestedAt: '2026-12-02T10:00:00Z' });

  it("picks the item's own row", () => {
    const sync = [row(null, 'ON_ITS_WAY'), row('d1', 'REFUSED', 'COMMENTS_LAYOUT'), row('d2', 'NOT_SENT_YET', 'SRP_CANNOT_TAKE_YET')];
    expect(itemSyncNote(sync, 'd1')).toEqual({ tone: 'error', text: "SRP's comment needs tidying in SRP before this item can be sent" });
    expect(itemSyncNote(sync, 'd2')).toEqual({ tone: 'wait', text: 'On its way to SRP' });
    expect(itemSyncNote(sync, 'd3')).toBeNull();
  });
  it('words a conflict without claiming what SRP has', () => {
    expect(itemSyncNote([row('d1', 'CONFLICT')], 'd1')).toEqual({ tone: 'error', text: 'SRP has a different value. Your change was not sent.' });
  });
  it('shows ⏳ for an item on its way now that COMMENTS is switched on', () => {
    expect(itemSyncNote([row('d1', 'ON_ITS_WAY')], 'd1')).toEqual({ tone: 'wait', text: 'On its way to SRP' });
  });
  it('counts item rows as pending', () => {
    expect(isPending([row('d1', 'NOT_SENT_YET')])).toBe(true);
    expect(isPending([row('d1', 'ON_ITS_WAY')])).toBe(true);
  });
});
