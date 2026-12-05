import { describe, expect, it } from 'vitest';
import { MAP_MODE_KEY, readMapMode, writeMapMode } from './mapMode';

function store(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; }, data };
}

describe('map mode switch (temporary, Q98)', () => {
  it('is A (tap opens full screen) unless B was chosen', () => {
    expect(readMapMode(store())).toBe('tap');
    expect(readMapMode(store({ [MAP_MODE_KEY]: 'drag' }))).toBe('drag');
    expect(readMapMode(store({ [MAP_MODE_KEY]: 'something else' }))).toBe('tap');
  });

  it('falls back to A when storage is missing or throws', () => {
    expect(readMapMode(null)).toBe('tap');
    expect(readMapMode({ getItem: () => { throw new Error('blocked'); }, setItem: () => {} })).toBe('tap');
  });

  it('remembers the choice, and survives storage that throws', () => {
    const s = store();
    writeMapMode(s, 'drag');
    expect(readMapMode(s)).toBe('drag');
    expect(() => writeMapMode({ getItem: () => null, setItem: () => { throw new Error('full'); } }, 'tap')).not.toThrow();
  });
});
