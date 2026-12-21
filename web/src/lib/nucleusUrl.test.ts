import { describe, it, expect } from 'vitest';
import { nucleusIdFromSearch, pageFromSearch, nucleusHref, nucleusFromUrl, viewKey, addressTarget, parsePage, pageUp, placeHref, placeIdFromSearch, placePageFromSearch, placeShowFromSearch, SHOW_ALL, type PlaceShow } from './nucleusUrl';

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

// A locality's or cluster's page (#493), by the place's id.
describe('a place in the address', () => {
  it('reads and writes its id', () => {
    expect(placeIdFromSearch('?place=p1')).toBe('p1');
    expect(placeIdFromSearch('?place=%20')).toBeNull();
    expect(placeIdFromSearch('')).toBeNull();
    expect(placeHref('a b&c')).toBe('/?place=a+b%26c');
  });
  it('gives way to a nucleus, so an address never means two pages', () => {
    expect(placeIdFromSearch('?place=p1&nucleus=id-a')).toBeNull();
  });
  it('keeps its open cards and scroll apart from a nucleus of the same name', () => {
    expect(viewKey({ nucleus: null, page: null, place: 'p1' })).toBe('place:p1');
  });
  it('is what Back or Forward opens, from the list or a nucleus', () => {
    expect(addressTarget('?place=p1', rows, { nucleus: null, page: null })).toEqual({ kind: 'place', id: 'p1', page: null, refetch: true });
    expect(addressTarget('?place=p1', rows, { nucleus: 'Riverside', page: null })).toEqual({ kind: 'place', id: 'p1', page: null, refetch: true });
  });
  it('loads the nucleus when going Back from a place to it', () => {
    expect(addressTarget('?nucleus=id-a', rows, { nucleus: null, page: null, place: 'p1' }))
      .toEqual({ kind: 'nucleus', name: 'Riverside', page: null, refetch: true });
  });
});

// Whom the place's page shows (#494).
describe("a place page's switches in the address", () => {
  it('come back as they were set, all six ways', () => {
    for (const side of ['EVERYONE', 'NOT_IN_NUCLEUS'] as const) for (const registered of ['ALL', 'REGISTERED', 'NOT_REGISTERED'] as const) {
      const show: PlaceShow = { side, registered };
      const search = placeHref('p1', show).slice(1);
      expect(placeShowFromSearch(search)).toEqual(show);
      expect(placeIdFromSearch(search)).toBe('p1');
    }
  });
  it('are the plain address for everyone, and everyone for anything unknown', () => {
    expect(placeHref('p1', SHOW_ALL)).toBe('/?place=p1');
    expect(placeShowFromSearch('?place=p1&show=x&registered=maybe')).toEqual(SHOW_ALL);
  });
});

describe("a gathering space of a place (#496)", () => {
  it('has its own address, which keeps the switches', () => {
    expect(placeHref('p1', SHOW_ALL, 'space:s1')).toBe('/?place=p1&space=s1');
    // A place's activities of one kind and one of them (#538), as a nucleus's.
    expect(placeHref('p1', SHOW_ALL, 'activities:cc')).toBe('/?place=p1&activities=cc');
    expect(placeHref('p1', SHOW_ALL, 'activity:jyg:a1')).toBe('/?place=p1&activities=jyg&activity=a1');
    expect(placePageFromSearch('?place=p1&activities=jyg&activity=a1')).toBe('activity:jyg:a1');
    expect(placePageFromSearch('?place=p1&activities=sc')).toBe('activities:sc');
    const show: PlaceShow = { side: 'EVERYONE', registered: 'REGISTERED' };
    expect(placeShowFromSearch(placeHref('p1', show, 'space:s1').slice(1))).toEqual(show);
    expect(viewKey({ nucleus: null, page: 'space:s1', place: 'p1' })).toBe('place:p1#space:s1');
  });
  it("a place's pages, and going between them keeps the place loaded", () => {
    expect(addressTarget('?place=p1&space=s1', [], { nucleus: null, page: null, place: 'p1' })).toEqual({ kind: 'place', id: 'p1', page: 'space:s1', refetch: false });
    expect(addressTarget('?place=p1', [], { nucleus: null, page: 'space:s1', place: 'p1' })).toEqual({ kind: 'place', id: 'p1', page: null, refetch: false });
    expect(addressTarget('?place=p2&space=s1', [], { nucleus: null, page: null, place: 'p1' })).toEqual({ kind: 'place', id: 'p2', page: 'space:s1', refetch: true });
    expect(addressTarget('?place=p1&activities=cc', [], { nucleus: null, page: null, place: 'p2' })).toEqual({ kind: 'place', id: 'p1', page: 'activities:cc', refetch: true });
  });
});
