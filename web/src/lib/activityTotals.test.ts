import { describe, expect, test } from 'vitest';
import { actTotal, countText, sumCounts } from './activityTotals';

const c = (number: number | null, participants: number | null, participantsFof: number | null) => ({ number, participants, participantsFof });

describe('sumCounts', () => {
  test('adds each field, skipping nulls', () => {
    expect(sumCounts([c(1, 10, 2), c(null, 5, null)])).toEqual({ ...c(1, 15, 2), waiting: false });
  });
  test('a field is null when every input is null (not recorded, not 0)', () => {
    expect(sumCounts([c(null, null, null), c(null, null, null)])).toEqual({ ...c(null, null, null), waiting: false });
  });
  test('nothing to add is all null', () => {
    expect(sumCounts([])).toEqual({ ...c(null, null, null), waiting: false });
  });
  test('real zeros stay zeros', () => {
    expect(sumCounts([c(0, 0, 0)])).toEqual({ ...c(0, 0, 0), waiting: false });
  });
});

describe('countText', () => {
  test('blank for not recorded, the number otherwise', () => {
    expect(countText(null)).toBe('');
    expect(countText(0)).toBe('0');
    expect(countText(12)).toBe('12');
  });
});

describe('actTotal', () => {
  test('adds the figures, counting blank and missing ones as nothing', () => {
    expect(actTotal([{ act: '2', part: '18', fof: '' }, { act: '1', part: '', fof: '3' }, undefined])).toEqual({ act: 3, part: 18, fof: 3, waiting: false });
  });
  test('leaves out a cell that is not a number', () => {
    expect(actTotal([{ act: 'x', part: '5a', fof: '-1' }, { act: '4', part: ' 2 ', fof: '1' }])).toEqual({ act: 4, part: 2, fof: 1, waiting: false });
  });
});

describe('totals that include a waiting activity (#563)', () => {
  test('sumCounts says it waits when any of its rows does', () => {
    const plain = { number: 1, participants: 2, participantsFof: null };
    expect(sumCounts([plain, { ...plain, waiting: true }]).waiting).toBe(true);
    expect(sumCounts([plain, { ...plain, waiting: false }]).waiting).toBe(false);
  });
  test('actTotal says it waits when any of its rows does', () => {
    const row = { act: '1', part: '2', fof: '' };
    expect(actTotal([row, { ...row, waiting: true }])).toEqual({ act: 2, part: 4, fof: 0, waiting: true });
    expect(actTotal([row, undefined]).waiting).toBe(false);
  });
});
