import { describe, expect, test } from 'vitest';
import type { SrpDataWarning } from '@/lib/clusterNotebook';
import { byPerson, warningLine } from './srpDataWarnings';

const person = (id: string) => ({ id, firstName: 'Ana', familyName: id, middleNames: null, nickname: null, place: null, placeSync: null, inSrp: true });
const w = (id: string, over: Partial<SrpDataWarning> = {}): SrpDataWarning =>
  ({ person: person(id), code: 'book_dated_not_completed', where: 'Book 1', message: 'has a date, not marked completed', firstSeen: '2026-12-30T10:00:00Z', lastSeen: '2026-12-31T09:00:00Z', ...over });

describe('SRP data to check (#684 list 2, Q310)', () => {
  test('the line: where, what is odd in srp-client\'s words, and when it was last seen', () => {
    expect(warningLine(w('a'))).toBe('Book 1: has a date, not marked completed · Dec 31, 2026');
  });
  test('about the record as a whole: no "where"', () => {
    expect(warningLine(w('a', { where: null, message: 'birthdate shown differently' }))).toBe('birthdate shown differently · Dec 31, 2026');
  });
  test('one row per person, in the order they first come (oldest first, as cluster-notebook sorts)', () => {
    const rows = byPerson([w('a'), w('b'), w('a', { where: 'Book 2' })]);
    expect(rows.map(r => [r.person.id, r.warnings.map(x => x.where)])).toEqual([['a', ['Book 1', 'Book 2']], ['b', ['Book 1']]]);
    expect(byPerson(null)).toEqual([]);
  });
});
