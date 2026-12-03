import { describe, expect, it } from 'vitest';
import type { NucleusSummary } from '@/types';
import { searchByName, searchNuclei } from './nucleusSearch';

const row = (nucleus: string) => ({ nucleus }) as unknown as NucleusSummary;
const rows = [row('Oak Hills'), row('Cedar Park'), row('Maple - Oak Court'), row('Birch')];

describe('searchNuclei', () => {
  it('matches part of a name in any case, sorted by name', () => {
    expect(searchNuclei(rows, 'OAK').map(r => r.nucleus)).toEqual(['Maple - Oak Court', 'Oak Hills']);
  });
  it('ignores surrounding spaces', () => {
    expect(searchNuclei(rows, '  park ').map(r => r.nucleus)).toEqual(['Cedar Park']);
  });
  it('returns nothing for no match, and nothing for a blank query', () => {
    expect(searchNuclei(rows, 'zzz')).toEqual([]);
    expect(searchNuclei(rows, '   ')).toEqual([]);
  });
});

describe('searchByName', () => {
  // The home search's rule for any list of named things (Admin linking, #272).
  it('names containing the text, in any case, by name; nothing for a blank query', () => {
    const items = [{ name: 'Maple Court' }, { name: 'Cedar Walk' }, { name: 'Maple Annex' }];
    expect(searchByName(items, ' maple ', i => i.name).map(i => i.name)).toEqual(['Maple Annex', 'Maple Court']);
    expect(searchByName(items, '  ', i => i.name)).toEqual([]);
  });
});
