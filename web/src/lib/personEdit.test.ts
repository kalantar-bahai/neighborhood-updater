import { describe, expect, it } from 'vitest';
import { diffForm, splitName, toForm, validateForm, type PersonForm, type PersonFormSource } from './personEdit';

const source = (over: Partial<PersonFormSource> = {}): PersonFormSource => ({
  firstName: 'Ada', familyName: 'Example', sex: 'FEMALE', birthdate: '1990-04-02', birthdateIsEstimated: false,
  address: '4 Elm St', phones: ['919-555-0100'], emails: ['ada@example.com'], devotionalHost: null, ...over,
});
const form = (over: Partial<PersonForm> = {}): PersonForm => ({ ...toForm(source()), ...over });
const TODAY = '2026-11-29';

describe('toForm', () => {
  it('turns missing values into empty inputs', () => {
    const f = toForm(source({ firstName: null, familyName: null, sex: null, birthdate: null, birthdateIsEstimated: null, address: null, phones: [], emails: [] }));
    expect(f).toEqual({
      firstName: '', familyName: '', sex: '', ageMode: 'year', birthdate: '', birthYear: '',
      address: '', phones: [], emails: [], devotionalHost: null,
    });
  });
  it('shows an estimated birthdate as its year', () => {
    const f = toForm(source({ birthdate: '1990-01-01', birthdateIsEstimated: true }));
    expect(f).toMatchObject({ ageMode: 'year', birthYear: '1990', birthdate: '' });
  });
  it('shows 1 January as a full date when it is not known to be estimated', () => {
    expect(toForm(source({ birthdate: '1990-01-01', birthdateIsEstimated: false }))).toMatchObject({ ageMode: 'birthdate', birthdate: '1990-01-01' });
    expect(toForm(source({ birthdate: '1990-01-01', birthdateIsEstimated: null }))).toMatchObject({ ageMode: 'birthdate', birthdate: '1990-01-01' });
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
  it('sends an estimated year only when it changes', () => {
    const before = form({ ageMode: 'year', birthdate: '', birthYear: '1990' });
    expect(diffForm(before, { ...before })).toEqual({});
    expect(diffForm(form(), form({ ageMode: 'year', birthYear: '1992' }))).toEqual({ estimatedBirthYear: 1992 });
    expect(diffForm(before, { ...before, ageMode: 'birthdate', birthdate: '1990-04-02' })).toEqual({ birthdate: '1990-04-02' });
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
  it('needs a first name', () => {
    expect(v({ firstName: ' ' })).toEqual({ firstName: 'Enter a first name' });
  });
  it('needs sex for someone in SRP, or once it was set', () => {
    expect(v({ sex: '' })).toEqual({ sex: 'Choose one' });
    expect(v({ sex: '' }, false, { sex: '' })).toEqual({});
    expect(v({ sex: '' }, false)).toEqual({ sex: 'Choose one' });
  });
  it('needs an age for someone in SRP, or once it was set', () => {
    const none = { ageMode: 'birthdate' as const, birthdate: '', birthYear: '' };
    expect(v(none)).toEqual({ birthdate: 'Enter a birthdate or an estimated birth year' });
    expect(v(none, false, none)).toEqual({});
    expect(v({ ageMode: 'year', birthdate: '', birthYear: '' }, false)).toEqual({ birthYear: 'Enter a birthdate or an estimated birth year' });
  });
  it('checks the birthdate', () => {
    expect(v({ birthdate: '2027-01-01' })).toEqual({ birthdate: "Birthdate can't be in the future" });
    expect(v({ birthdate: '1900-01-01' })).toEqual({ birthdate: 'Check the year' });
  });
  it('checks the estimated year', () => {
    for (const birthYear of ['90', '2027', '1900', '19x0']) {
      expect(v({ ageMode: 'year', birthYear })).toEqual({ birthYear: 'Enter a year like 1990' });
    }
    expect(v({ ageMode: 'year', birthYear: '2026' })).toEqual({});
  });
  it('keeps the address of someone in SRP', () => {
    expect(v({ address: '  ' })).toEqual({ address: 'Enter an address' });
    expect(v({ address: '' }, false)).toEqual({});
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
