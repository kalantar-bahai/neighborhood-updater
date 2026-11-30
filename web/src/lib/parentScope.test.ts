import { describe, expect, it } from 'vitest';
import type { PermissionSet } from './clusterNotebook';
import { NO_ACCESS, childTag, itemPermissions, readScope, scopeSwitchLabel, totalsCaption, writeScope } from './parentScope';

const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };

describe('readScope / writeScope', () => {
  it('defaults to including when nothing usable is stored', () => {
    expect(readScope(null)).toBe('including');
    expect(readScope(throwing)).toBe('including');
    expect(readScope({ getItem: () => null })).toBe('including');
    expect(readScope({ getItem: () => 'bogus' })).toBe('including');
  });
  it('reads a stored choice', () => {
    expect(readScope({ getItem: k => (k === 'nucleusScope' ? 'only' : null) })).toBe('only');
    expect(readScope({ getItem: () => 'including' })).toBe('including');
  });
  it('writes under nucleusScope, and never throws', () => {
    const saved: Record<string, string> = {};
    writeScope({ setItem: (k, v) => { saved[k] = v; } }, 'only');
    expect(saved).toEqual({ nucleusScope: 'only' });
    expect(() => writeScope(throwing, 'only')).not.toThrow();
    expect(() => writeScope(null, 'only')).not.toThrow();
  });
});

describe('scopeSwitchLabel', () => {
  it('no switch without children', () => {
    expect(scopeSwitchLabel(0)).toBeNull();
  });
  it('counts the children', () => {
    expect(scopeSwitchLabel(1)).toBe('Including 1 child neighbourhood');
    expect(scopeSwitchLabel(3)).toBe('Including 3 child neighbourhoods');
  });
});

describe('totalsCaption', () => {
  it('says what the totals cover and that they are read only', () => {
    expect(totalsCaption(1)).toBe('Totals for this and 1 child neighbourhood · read only');
    expect(totalsCaption(3)).toBe('Totals for this and 3 child neighbourhoods · read only');
  });
});

describe('childTag', () => {
  it("tags only a child's items", () => {
    expect(childTag('Maple Court', 'Maple Court')).toBe('');
    expect(childTag('Maple Court', 'Maple Annex')).toBe(' · Maple Annex');
  });
});

describe('itemPermissions', () => {
  const perms = (canWrite: boolean): PermissionSet => ({ ...NO_ACCESS, canRead: true, canWrite });
  const all = { 'maple court': perms(true), 'maple annex': perms(false) };
  it("uses the row's own nucleus, not the page's", () => {
    expect(itemPermissions('Maple Annex', all).canWrite).toBe(false);
    expect(itemPermissions('Maple Court', all).canWrite).toBe(true);
    expect(itemPermissions(' maple COURT ', all).canWrite).toBe(true);
  });
  it('no access for a nucleus not in the map', () => {
    expect(itemPermissions('Elsewhere', all)).toEqual(NO_ACCESS);
  });
});
