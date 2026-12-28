import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { includedNucleiTitle, includedTitle, opensAtFirst } from './cards';

const src = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

describe('the cards of a nucleus and of a place (#518)', () => {
  it('start open or closed as the owner chose', () => {
    expect(['diagram', 'people', 'families', 'activities', 'narrative'].every(opensAtFirst)).toBe(true);
    expect(['identity', 'assembly', 'srp', 'map', 'nuclei', 'children', 'gatherings', 'participation', 'details', 'overview', 'access', 'danger'].some(opensAtFirst)).toBe(false);
  });
  it('take that from here on both pages, with no default of their own', () => {
    for (const page of ['../components/DetailView.tsx', '../components/PlaceView.tsx']) {
      expect(src(page)).toContain('?? opensAtFirst(key)');
      expect(src(page)).not.toMatch(/\?\? (true|false)|card\('\w+', (true|false)\)/);
    }
  });
  it('name the list of nuclei the same', () => { expect(includedNucleiTitle(3)).toBe('Included nuclei · 3'); });
  // #626: an Area's card counts nuclei and localities together.
  it('an Area\'s card: Included · n', () => { expect(includedTitle(4)).toBe('Included · 4'); });
});
