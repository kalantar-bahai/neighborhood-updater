import { describe, expect, it } from 'vitest';
import {
  ENTRY_YEAR_MAX, ENTRY_YEAR_MIN, draftEntry, emptyDraft, entryInput, entryText, nameChoices, peopleText, programOrder,
  sameEntry, sessionChoices, sortEntries, validateDraft, yearChoices,
  type YearEntry,
} from './itemEntries';

// Summer of Service entries (ENTRIES items, cluster-notebook #206). Made-up programs and names.
const programs = [{ key: 'p1', label: 'Camp' }, { key: 'p2', label: 'Service Team' }];
const e = (over: Partial<YearEntry> = {}): YearEntry => ({ year: 2026, program: 'p1', name: 'Oak', session: 2, ageCategory: 'YOUTH', ...over });

describe('sortEntries', () => {
  it('puts the newest year first, keeping the order within a year', () => {
    const list = [e({ year: 2024, name: 'A' }), e({ year: 2026, name: 'B' }), e({ year: 2024, name: 'C' }), e({ year: 2026, name: 'D' })];
    expect(sortEntries(list).map(x => x.name)).toEqual(['B', 'D', 'A', 'C']);
  });
  it('leaves the list it was given alone', () => {
    const list = [e({ year: 2024 }), e({ year: 2026 })];
    sortEntries(list);
    expect(list[0].year).toBe(2024);
  });
});

describe('entryText', () => {
  it('reads year · program · name · session · age category', () => {
    expect(entryText(e(), programs)).toBe('2026 · Camp · Oak · Session 2 · Youth');
  });
  it('leaves out what is not recorded, and shows an unknown program by its key', () => {
    expect(entryText(e({ program: 'gone', name: null, session: null, ageCategory: null }), programs)).toBe('2026 · gone');
  });
});

describe('sameEntry', () => {
  it('compares year, program, name (ignoring case) and session, not the age category', () => {
    expect(sameEntry(e(), e({ name: 'OAK', ageCategory: 'ADULT' }))).toBe(true);
    expect(sameEntry(e(), e({ session: 3 }))).toBe(false);
    expect(sameEntry(e({ name: null }), e({ name: null }))).toBe(true);
    expect(sameEntry(e({ name: null }), e())).toBe(false);
  });
});

describe('validateDraft', () => {
  const ok = { year: '2026', program: 'p1', name: 'Oak', session: '2', ageCategory: 'YOUTH' as const };
  it('takes a complete entry, and one with only a year and a program', () => {
    expect(validateDraft(ok, programs, [])).toBeNull();
    expect(validateDraft({ ...ok, name: ' ', session: '', ageCategory: '' }, programs, [])).toBeNull();
  });
  it(`wants a year from ${ENTRY_YEAR_MIN} to ${ENTRY_YEAR_MAX}`, () => {
    for (const year of ['', '1899', '2101', '20x6', '2026.5']) {
      expect(validateDraft({ ...ok, year }, programs, [])).toBe(`Enter a year from ${ENTRY_YEAR_MIN} to ${ENTRY_YEAR_MAX}`);
    }
  });
  it('wants a known program', () => {
    expect(validateDraft({ ...ok, program: '' }, programs, [])).toBe('Choose a program');
    expect(validateDraft({ ...ok, program: 'gone' }, programs, [])).toBe('Choose a program');
  });
  it('wants the name as one word of ASCII letters and digits, with a letter, 40 at most', () => {
    for (const name of ['Oak Tree', '42', '-', 'Oak-2', 'Élan', 'a'.repeat(41)]) {
      expect(validateDraft({ ...ok, name }, programs, [])).toBe('Name: one word of letters and digits, 40 at most');
    }
    expect(validateDraft({ ...ok, name: 'Oak2' }, programs, [])).toBeNull();
    expect(validateDraft({ ...ok, name: 'a'.repeat(40) }, programs, [])).toBeNull();
  });
  it('wants a session from 1 to 99', () => {
    for (const session of ['0', '100', '1.5', 'two']) expect(validateDraft({ ...ok, session }, programs, [])).toBe('Session: a number from 1 to 99');
  });
  it('refuses one already listed', () => {
    expect(validateDraft({ ...ok, name: 'oak', ageCategory: 'ADULT' }, programs, [e()])).toBe('Already listed');
  });
});

describe('draftEntry', () => {
  it('trims and turns blanks into null', () => {
    expect(draftEntry({ year: ' 2025 ', program: 'p2', name: ' ', session: '', ageCategory: '' }))
      .toEqual({ year: 2025, program: 'p2', name: null, session: null, ageCategory: null });
  });
  it('starts a free entry from the year and age category picked', () => {
    expect(emptyDraft(2026, 'YOUTH')).toEqual({ year: '2026', program: '', name: '', session: '', ageCategory: 'YOUTH' });
  });
});

describe('entryInput', () => {
  it('leaves the age category out when none is chosen, so the person’s own is used', () => {
    expect(entryInput(e({ ageCategory: null, name: null }))).toEqual({ year: 2026, program: 'p1', name: null, session: 2 });
    expect(entryInput(e())).toEqual({ year: 2026, program: 'p1', name: 'Oak', session: 2, ageCategory: 'YOUTH' });
  });
});

describe('dropdown choices', () => {
  const c = (program: string, name: string | null, session: number | null, people: number) => ({ program, name, session, people });
  const choices = [c('p1', 'Oak', 1, 2), c('p1', 'Oak', 2, 3), c('p1', null, null, 1), c('p1', 'oak', 3, 0), c('p2', 'Elm', null, 0)];
  it('lists the programs used that year first, keeping option order', () => {
    expect(programOrder([{ key: 'p0', label: 'Team' }, ...programs], choices).map(o => o.key)).toEqual(['p1', 'p2', 'p0']);
  });
  it('lists the names for a program, one per name ignoring case, with the people summed', () => {
    expect(nameChoices(choices, 'p1')).toEqual([{ value: 'Oak', people: 5 }, { value: null, people: 1 }]);
    expect(nameChoices(choices, 'p3')).toEqual([]);
  });
  it('lists the sessions for a program and name (ignoring case; blank is no name)', () => {
    expect(sessionChoices(choices, 'p1', 'OAK')).toEqual([{ value: 1, people: 2 }, { value: 2, people: 3 }, { value: 3, people: 0 }]);
    expect(sessionChoices(choices, 'p1', '')).toEqual([{ value: null, people: 1 }]);
  });
  it('says how many people have it', () => {
    expect([0, 1, 4].map(peopleText)).toEqual(['no one yet', '1 person', '4 people']);
  });
});

describe('yearChoices', () => {
  it('offers this year and the years with entries, newest first, without repeats', () => {
    expect(yearChoices([2025, 2023], 2026)).toEqual([2026, 2025, 2023]);
    expect(yearChoices([2026, 2025], 2026)).toEqual([2026, 2025]);
  });
});
