import { describe, expect, it } from 'vitest';
import { NEW_OPTION_MESSAGE, foldText, matchingOption, newOptionProblem, suggestOptions } from './tagPicker';

// Tag picker for long multi-choice items (#234, cluster-notebook #211). Made-up options.
const options = [
  { key: 'a', label: 'English' }, { key: 'b', label: 'Español' }, { key: 'c', label: 'Haitian Creole' },
  { key: 'd', label: 'Portuguese' }, { key: 'e', label: 'French' },
];

describe('foldText', () => {
  it('ignores case, accents and spacing', () => {
    expect(foldText('  Español ')).toBe('espanol');
    expect(foldText('Haitian   Creole')).toBe('haitian creole');
  });
});

describe('suggestOptions', () => {
  it('suggests options whose label contains the text, those starting with it first', () => {
    expect(suggestOptions(options, [], 'en').map(o => o.key)).toEqual(['a', 'e']);
    expect(suggestOptions(options, [], 'esp').map(o => o.key)).toEqual(['b']);
    expect(suggestOptions(options, [], 'CREOLE').map(o => o.key)).toEqual(['c']);
  });
  it('leaves out those already chosen, and suggests nothing for blank text', () => {
    expect(suggestOptions(options, ['a'], 'en').map(o => o.key)).toEqual(['e']);
    expect(suggestOptions(options, [], '  ')).toEqual([]);
  });
  it('suggests at most the number asked', () => {
    expect(suggestOptions(options, [], 'e', 2)).toHaveLength(2);
  });
});

describe('matchingOption', () => {
  it('finds the option with the same label, ignoring case, accents and spacing', () => {
    expect(matchingOption(options, 'espanol')?.key).toBe('b');
    expect(matchingOption(options, 'haitian  creole')?.key).toBe('c');
    expect(matchingOption(options, 'Creole')).toBeUndefined();
  });
});

describe('newOptionProblem', () => {
  it('takes letters, digits, spaces and . / - _, accents included, 40 at most', () => {
    for (const ok of ['Tagalog', 'Español', 'Haitian Creole', 'Sign language (no)'.slice(0, 13), 'A.B/C-D_E', 'x'.repeat(40)]) {
      expect(newOptionProblem(ok)).toBeNull();
    }
  });
  it('says a new option starts and ends with a letter or digit, as the server does', () => {
    expect(NEW_OPTION_MESSAGE).toContain('starting and ending with a letter or digit');
  });
  it('refuses what cannot form a tag, with the server’s wording', () => {
    for (const bad of ['', '  ', "N'ko", 'a,b', '#x', 'x;', '-x', 'x-', 'Ελληνικά', '中文', 'x'.repeat(41)]) {
      expect(newOptionProblem(bad)).toBe(NEW_OPTION_MESSAGE);
    }
  });
});
