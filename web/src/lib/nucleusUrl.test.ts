import { describe, it, expect } from 'vitest';
import { nucleusIdFromSearch, pageFromSearch, nucleusHref, nucleusFromUrl, viewKey, addressTarget, parsePage, pageUp } from './nucleusUrl';

const rows = [
  { id: 'id-a', nucleus: 'Riverside' },
  { id: 'id-b', nucleus: 'Elm Park' },
];

describe('nucleusIdFromSearch', () => {
  it('reads the nucleus id from the query string', () => {
    expect(nucleusIdFromSearch('?nucleus=id-a')).toBe('id-a');
  });
  it('is null when there is none, or it is blank', () => {
    expect(nucleusIdFromSearch('')).toBeNull();
    expect(nucleusIdFromSearch('?other=1')).toBeNull();
    expect(nucleusIdFromSearch('?nucleus=')).toBeNull();
    expect(nucleusIdFromSearch('?nucleus=%20')).toBeNull();
  });
});

describe('pageFromSearch', () => {
  it('reads a space from the query string', () => {
    expect(pageFromSearch('?nucleus=a&space=s1')).toBe('space:s1');
  });
  it('reads an activity list, or one activity in it', () => {
    expect(pageFromSearch('?nucleus=a&activities=cc')).toBe('activities:cc');
    expect(pageFromSearch('?nucleus=a&activities=jyg&activity=x1')).toBe('activity:jyg:x1');
  });
  it('is null when there is none, it is blank, or the kind is not one we show', () => {
    expect(pageFromSearch('?nucleus=a')).toBeNull();
    expect(pageFromSearch('?space=%20')).toBeNull();
    expect(pageFromSearch('?nucleus=a&activities=dg')).toBeNull();
    expect(pageFromSearch('?nucleus=a&activity=x1')).toBeNull();
  });
});

describe('parsePage and pageUp', () => {
  it('splits a page key into its parts', () => {
    expect(parsePage('space:s1')).toEqual({ kind: 'space', id: 's1' });
    expect(parsePage('activities:sc')).toEqual({ kind: 'activities', code: 'sc' });
    expect(parsePage('activity:cc:x:1')).toEqual({ kind: 'activity', code: 'cc', id: 'x:1' });
    expect(parsePage(null)).toBeNull();
    expect(parsePage('activities:dg')).toBeNull();
  });
  it('one level up: an activity goes back to its list, anything else to the nucleus page', () => {
    expect(pageUp('activity:cc:x1')).toBe('activities:cc');
    expect(pageUp('activities:cc')).toBeNull();
    expect(pageUp('space:s1')).toBeNull();
  });
});

describe('nucleusHref', () => {
  it('puts the id in the address, encoded', () => {
    expect(nucleusHref('id-a')).toBe('/?nucleus=id-a');
    expect(nucleusHref('a b&c')).toBe('/?nucleus=a+b%26c');
  });
  it('is the home page with no id', () => {
    expect(nucleusHref(null)).toBe('/');
  });
  it('adds the page after the nucleus when given one', () => {
    expect(nucleusHref('a', 'space:s1')).toBe('/?nucleus=a&space=s1');
    expect(nucleusHref('a', 'activities:cc')).toBe('/?nucleus=a&activities=cc');
    expect(nucleusHref('a', 'activity:cc:x1')).toBe('/?nucleus=a&activities=cc&activity=x1');
  });
  it('ignores the space when there is no nucleus', () => {
    expect(nucleusHref(null, 'space:s1')).toBe('/');
  });
});

describe('nucleusFromUrl', () => {
  it('finds the row the address points at', () => {
    expect(nucleusFromUrl('?nucleus=id-b', rows)).toEqual({ kind: 'open', name: 'Elm Park' });
  });
  it('is none when the address names no nucleus', () => {
    expect(nucleusFromUrl('', rows)).toEqual({ kind: 'none' });
  });
  // Removed, or not readable by this user: the list shows, with a note.
  it('is missing when the id is not among the rows', () => {
    expect(nucleusFromUrl('?nucleus=gone', rows)).toEqual({ kind: 'missing' });
  });
});

describe('viewKey', () => {
  it('is empty for the list, the name for a nucleus, and name plus space for a space', () => {
    expect(viewKey({ nucleus: null, page: null })).toBe('');
    expect(viewKey({ nucleus: 'Riverside', page: null })).toBe('Riverside');
    expect(viewKey({ nucleus: 'Riverside', page: 'space:s1' })).toBe('Riverside#space:s1');
    expect(viewKey({ nucleus: 'Riverside', page: 'activity:cc:x1' })).toBe('Riverside#activity:cc:x1');
  });
});

describe('addressTarget', () => {
  const none = { nucleus: null, page: null };
  it('is the list when the address names no readable nucleus', () => {
    expect(addressTarget('', rows, none)).toEqual({ kind: 'list' });
    expect(addressTarget('?nucleus=gone&space=s1', rows, { nucleus: 'Riverside', page: 'space:s1' })).toEqual({ kind: 'list' });
  });
  it('loads a nucleus that is not the one shown, with its space if any', () => {
    expect(addressTarget('?nucleus=id-a', rows, none)).toEqual({ kind: 'nucleus', name: 'Riverside', page: null, refetch: true });
    expect(addressTarget('?nucleus=id-a&space=s1', rows, { nucleus: 'Elm Park', page: null }))
      .toEqual({ kind: 'nucleus', name: 'Riverside', page: 'space:s1', refetch: true });
  });
  // Back from a space to its nucleus, Forward into it again, or between two of its spaces: the nucleus is loaded.
  it('keeps the loaded nucleus when only the space changes', () => {
    expect(addressTarget('?nucleus=id-a', rows, { nucleus: 'Riverside', page: 'space:s1' }))
      .toEqual({ kind: 'nucleus', name: 'Riverside', page: null, refetch: false });
    expect(addressTarget('?nucleus=id-a&space=s1', rows, { nucleus: 'Riverside', page: null }))
      .toEqual({ kind: 'nucleus', name: 'Riverside', page: 'space:s1', refetch: false });
    expect(addressTarget('?nucleus=id-a&space=s2', rows, { nucleus: 'Riverside', page: 'space:s1' }))
      .toEqual({ kind: 'nucleus', name: 'Riverside', page: 'space:s2', refetch: false });
  });
  it('reloads when the address names exactly what is shown', () => {
    expect(addressTarget('?nucleus=id-a', rows, { nucleus: 'Riverside', page: null }))
      .toEqual({ kind: 'nucleus', name: 'Riverside', page: null, refetch: true });
  });
});
