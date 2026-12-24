import { describe, expect, it } from 'vitest';
import { linkCreateTarget, linkEntryFromSearch, returnHref, safeReturnTo } from './returnTo';

describe('safeReturnTo', () => {
  it('accepts https on kalantar.us and its subdomains', () => {
    expect(safeReturnTo('https://tutors.kalantar.us/circles?x=1')).toBe('https://tutors.kalantar.us/circles?x=1');
    expect(safeReturnTo('https://kalantar.us/')).toBe('https://kalantar.us/');
    expect(safeReturnTo('https://a.b.kalantar.us/p')).toBe('https://a.b.kalantar.us/p');
  });
  it('rejects http, other domains, look-alikes and script URLs', () => {
    for (const bad of [
      'http://tutors.kalantar.us/', 'https://kalantar.us.evil.example/', 'https://evilkalantar.us/', 'https://evil.example/?kalantar.us',
      'javascript:alert(1)', 'JavaScript://tutors.kalantar.us/%0aalert(1)', 'data:text/html,hi', '//tutors.kalantar.us/', '/circles',
      'https://tutors.kalantar.us:8443/', 'https://tutors.kalantar.us./', 'not a url', '',
    ]) expect(safeReturnTo(bad), bad).toBeNull();
    expect(safeReturnTo(null)).toBeNull();
    const withLogin = new URL('https://tutors.kalantar.us/');
    withLogin.username = 'u';
    expect(safeReturnTo(withLogin.href)).toBeNull();
  });
});

describe('returnHref', () => {
  it('adds the activity or change id, keeping what is there', () => {
    expect(returnHref('https://tutors.kalantar.us/c?x=1')).toBe('https://tutors.kalantar.us/c?x=1');
    expect(returnHref('https://tutors.kalantar.us/c?x=1', { activity: 'a 1' })).toBe('https://tutors.kalantar.us/c?x=1&activity=a+1');
    expect(returnHref('https://tutors.kalantar.us/c', { change: 'ch1' })).toBe('https://tutors.kalantar.us/c?change=ch1');
  });
});

describe('linkEntryFromSearch', () => {
  it('reads new=1, a checked returnTo and the places to choose from', () => {
    const rt = encodeURIComponent('https://tutors.kalantar.us/c');
    expect(linkEntryFromSearch(`?activities=sc&new=1&returnTo=${rt}&places=p1,p2,p1,%20`)).toEqual({
      create: true, returnTo: 'https://tutors.kalantar.us/c', places: ['p1', 'p2'],
    });
    expect(linkEntryFromSearch('?nucleus=n1&returnTo=https://evil.example/')).toEqual({ create: false, returnTo: null, places: [] });
  });
  it('keeps at most 20 places', () => {
    const many = Array.from({ length: 30 }, (_, i) => `p${i}`).join(',');
    expect(linkEntryFromSearch(`?places=${many}`).places).toHaveLength(20);
  });
});

describe('linkCreateTarget', () => {
  const rows = [{ id: 'n1', nucleus: 'Birch Row' }, { id: 'n2', nucleus: 'Cedar Walk' }];
  it('a link with no nucleus or place, a kind and places: nuclei by name, the rest as place ids', () => {
    expect(linkCreateTarget('?activities=sc&new=1&places=n2,loc1,n1', rows)).toEqual({ code: 'sc', nuclei: ['Cedar Walk', 'Birch Row'], places: ['loc1'] });
  });
  it('is not one without new=1, places or a known kind, or when the link opens a nucleus or place', () => {
    expect(linkCreateTarget('?activities=sc&places=n1', rows)).toBeNull();
    expect(linkCreateTarget('?activities=sc&new=1', rows)).toBeNull();
    expect(linkCreateTarget('?activities=dg&new=1&places=n1', rows)).toBeNull();
    expect(linkCreateTarget('?nucleus=n1&activities=sc&new=1&places=n1', rows)).toBeNull();
    expect(linkCreateTarget('?place=loc1&activities=sc&new=1&places=n1', rows)).toBeNull();
  });
});
