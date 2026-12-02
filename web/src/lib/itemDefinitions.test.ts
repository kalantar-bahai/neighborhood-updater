import { describe, expect, it } from 'vitest';
import type { ItemDefinition } from './clusterNotebook';
import { KIND_LABELS, emptyDefinitionForm, programRef, roleChoices, moveDefinition, toDefinitionForm, toDefinitionInput, validateDefinition, type DefinitionForm } from './itemDefinitions';

const def = (over: Partial<ItemDefinition> = {}): ItemDefinition => ({
  id: 'd1', name: 'Grade band', kind: 'CHOICE', options: [{ key: 'lo', label: 'Lower', srpTag: 'lower' }],
  appliesToPlaces: ['p1'], appliesToAges: ['CHILD'], seeRoles: null, editRoles: ['accompanier'],
  srpTag: null, srpVariants: ['Lower'], position: 2, retired: false, retiredAt: null, valueCount: 3, display: 'CHECKBOXES', ...over,
});
const form = (over: Partial<DefinitionForm> = {}): DefinitionForm => ({ ...emptyDefinitionForm(1), name: 'School', kind: 'VALUE', ...over });

describe('KIND_LABELS', () => {
  it('names every kind', () => {
    expect(Object.keys(KIND_LABELS).sort()).toEqual(['CHOICE', 'ENTRIES', 'MARKER', 'PROGRAMS', 'VALUE']);
  });
});

describe('toDefinitionForm / toDefinitionInput', () => {
  it('round-trips a definition', () => {
    const d = def();
    const { id: _id, retired: _r, retiredAt: _ra, valueCount: _v, display: _d, ...input } = d;
    expect(toDefinitionInput(toDefinitionForm(d))).toEqual(input);
  });
  it('trims, turns blanks into null, and splits variants one per line', () => {
    const f = form({ name: '  School ', srpTag: '  ', srpVariants: ' sch\n\nSchool \nsch ' });
    expect(toDefinitionInput(f)).toMatchObject({ name: 'School', srpTag: null, srpVariants: ['sch', 'School'] });
  });
  it('sends no options for a kind without a list, and drops blank new options', () => {
    expect(toDefinitionInput(form({ options: [{ label: 'x', srpTag: '' }] })).options).toEqual([]);
    const f = form({ kind: 'PROGRAMS', options: [{ key: 'a', label: ' Camp A ', srpTag: ' ' }, { label: '  ', srpTag: '' }] });
    expect(toDefinitionInput(f).options).toEqual([{ key: 'a', label: 'Camp A', srpTag: null }]);
  });
  it('sends how a multi-choice list is shown (cluster-notebook #211), and leaves it out for other kinds', () => {
    const tags = def({ kind: 'PROGRAMS', display: 'TAGS' });
    expect(toDefinitionForm(tags).display).toBe('TAGS');
    expect(toDefinitionInput(toDefinitionForm(tags)).display).toBe('TAGS');
    expect(toDefinitionInput(form({ kind: 'PROGRAMS' })).display).toBe('CHECKBOXES');
    expect('display' in toDefinitionInput(form({ kind: 'CHOICE', display: 'TAGS' }))).toBe(false);
  });
  it('sends null roles for "anyone who can edit the person"', () => {
    expect(toDefinitionInput(form({ seeAll: true, seeRoles: ['contact'], editAll: false, editRoles: ['contact'] })))
      .toMatchObject({ seeRoles: null, editRoles: ['contact'] });
  });
});

describe('validateDefinition', () => {
  it('needs a tag to end in a letter or digit (stage 2b)', () => {
    expect(validateDefinition(form({ srpTag: 'SCH-' }))).toEqual({ srpTag: 'Letters and digits, with - _ . only between them' });
    expect(validateDefinition(form({ srpTag: 'SCH.' }))).toEqual({ srpTag: 'Letters and digits, with - _ . only between them' });
    expect(validateDefinition(form({ srpTag: 'A' }))).toEqual({});
    expect(validateDefinition(form({ srpVariants: 'sch_' }))).toEqual({ srpVariants: 'Letters and digits, with - _ . only between them' });
  });
  it('needs a distinct tag on every option of a tagged list, none equal to another option\'s name (stage 2b)', () => {
    const choice = (options: { label: string; srpTag: string }[], srpTag = 'GB') => validateDefinition(form({ kind: 'CHOICE', srpTag, options }));
    expect(choice([{ label: 'Lower', srpTag: 'lo' }, { label: 'Upper', srpTag: 'hi' }])).toEqual({});
    expect(choice([{ label: 'Lower', srpTag: 'lo' }, { label: 'Upper', srpTag: '' }])).toEqual({ options: 'Give every option a tag' });
    expect(choice([{ label: 'Lower', srpTag: 'lo' }, { label: 'Upper', srpTag: 'LO' }])).toEqual({ options: 'Two options have the same tag' });
    expect(choice([{ label: 'Lower', srpTag: 'upper' }, { label: 'Upper', srpTag: 'hi' }])).toEqual({ options: "A tag is another option's name" });
    expect(choice([{ label: 'Lower', srpTag: 'lower' }, { label: 'Upper', srpTag: 'upper' }])).toEqual({});
    expect(choice([{ label: 'Lower', srpTag: '' }, { label: 'Upper', srpTag: '' }], '')).toEqual({});
  });
  it('passes a plain text item', () => {
    expect(validateDefinition(form())).toEqual({});
  });
  it('needs a name of at most 80 characters', () => {
    expect(validateDefinition(form({ name: ' ' }))).toEqual({ name: 'Enter a name' });
    expect(validateDefinition(form({ name: 'x'.repeat(81) }))).toEqual({ name: '80 characters at most' });
  });
  it('needs options for a list, each named once', () => {
    expect(validateDefinition(form({ kind: 'CHOICE', options: [] }))).toEqual({ options: 'Add an option' });
    expect(validateDefinition(form({ kind: 'CHOICE', options: [{ label: 'A', srpTag: '' }, { label: ' a ', srpTag: '' }] }))).toEqual({ options: 'Two options have the same name' });
    expect(validateDefinition(form({ kind: 'CHOICE', options: [{ label: 'x'.repeat(81), srpTag: '' }] }))).toEqual({ options: 'Option names: 80 characters at most' });
  });
  it('takes SRP tags as letters, digits, - _ . without #', () => {
    expect(validateDefinition(form({ srpTag: 'SCH' }))).toEqual({});
    expect(validateDefinition(form({ srpTag: 'sos-camp_1.2' }))).toEqual({});
    expect(validateDefinition(form({ srpTag: '#SCH' }))).toEqual({ srpTag: 'Letters and digits, with - _ . only between them' });
    expect(validateDefinition(form({ srpTag: 'SCH=' }))).toEqual({ srpTag: 'Letters and digits, with - _ . only between them' });
    expect(validateDefinition(form({ srpTag: '-SCH' }))).toEqual({ srpTag: 'Letters and digits, with - _ . only between them' });
    expect(validateDefinition(form({ srpTag: 'x'.repeat(41) }))).toEqual({ srpTag: 'Letters and digits, with - _ . only between them' });
    expect(validateDefinition(form({ srpVariants: 'sch\n#School' }))).toEqual({ srpVariants: 'Letters and digits, with - _ . only between them' });
    expect(validateDefinition(form({ kind: 'CHOICE', options: [{ label: 'A', srpTag: '#a' }] }))).toEqual({ options: 'Tags: letters and digits, with - _ . only between them' });
  });
  it('needs a role when limited to roles', () => {
    expect(validateDefinition(form({ seeAll: false, seeRoles: [] }))).toEqual({ seeRoles: 'Choose a role' });
    expect(validateDefinition(form({ editAll: false, editRoles: [] }))).toEqual({ editRoles: 'Choose a role' });
  });
});

describe('moveDefinition', () => {
  const list = [def({ id: 'a', position: 1 }), def({ id: 'b', position: 2 }), def({ id: 'c', position: 5 })];
  it('swaps positions with the neighbour', () => {
    const moves = moveDefinition(list, 'c', -1);
    expect(moves.map(m => [m.id, m.input.position])).toEqual([['c', 2], ['b', 5]]);
  });
  it('does nothing at either end', () => {
    expect(moveDefinition(list, 'a', -1)).toEqual([]);
    expect(moveDefinition(list, 'c', 1)).toEqual([]);
  });
});

describe('roleChoices', () => {
  it('offers the item roles, then any other role already on the definition', () => {
    const roles = roleChoices(['ABM-Assistant', 'contact']).map(r => r.role);
    expect(roles).toEqual(['accompanier', 'contact', 'ATC', 'ATC-Collaborator', 'CIC', 'CIC-Collaborator', 'LSA', 'abm-assistant', 'ABM-Assistant']);
  });
});

// Entries by year (Summer of Service, cluster-notebook #206). Made-up programs and names.
describe('ENTRIES definitions', () => {
  const programs = [{ key: 'p1', label: 'Camp', srpTag: 'CMP' }, { label: 'Service Team', srpTag: 'TEAM' }];
  const sos = (over: Partial<DefinitionForm> = {}) => form({ name: 'Summer of Service', kind: 'ENTRIES', srpTag: 'SOS', options: programs, ...over });
  const row = (over: Partial<DefinitionForm['known'][number]> = {}) => ({ year: '2026', program: 'p1', name: 'Oak', session: '2', ...over });

  it('reads and sends the known list; leaves it out for other kinds', () => {
    const d = def({ kind: 'ENTRIES', srpTag: 'SOS', known: [{ year: 2026, program: 'p1', name: 'Oak', session: 2, ageCategory: null }, { year: 2025, program: 'p1', name: null, session: null, ageCategory: null }] });
    const f = toDefinitionForm(d);
    expect(f.known).toEqual([row(), row({ year: '2025', name: '', session: '' })]);
    expect(toDefinitionInput(f).known).toEqual([{ year: 2026, program: 'p1', name: 'Oak', session: 2 }, { year: 2025, program: 'p1', name: null, session: null }]);
    expect(toDefinitionInput(form({ known: [row()] }))).not.toHaveProperty('known');
    expect(toDefinitionForm(def()).known).toEqual([]);
  });
  it('names a program by its key, or a new one by its tag', () => {
    expect(programRef(programs[0])).toBe('p1');
    expect(programRef(programs[1])).toBe('TEAM');
    expect(programRef({ srpTag: ' ' })).toBeNull();
  });
  it('passes a tagged item with tagged programs and good known entries', () => {
    expect(validateDefinition(sos({ known: [row(), row({ program: 'TEAM', name: '', session: '' })] }))).toEqual({});
  });
  it('needs an SRP tag on the item and on every program', () => {
    expect(validateDefinition(sos({ srpTag: '' }))).toEqual({ srpTag: 'Entries by year need an SRP tag' });
    expect(validateDefinition(sos({ options: [programs[0], { label: 'Team', srpTag: '' }] }))).toEqual({ options: 'Give every program a tag' });
  });
  it('checks each known entry like a person\'s, naming the row', () => {
    expect(validateDefinition(sos({ known: [row(), row({ year: '1800' })] }))).toEqual({ known: 'Row 2: Enter a year from 1900 to 2100' });
    expect(validateDefinition(sos({ known: [row({ program: 'gone' })] }))).toEqual({ known: 'Row 1: Choose a program' });
    expect(validateDefinition(sos({ known: [row(), row({ name: 'OAK' })] }))).toEqual({ known: 'Row 2: Already listed' });
  });
});
