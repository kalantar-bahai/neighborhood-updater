import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const card = readFileSync(join(__dirname, 'SrpReadsCard.tsx'), 'utf8');

// Owner 2026-12-18: the Locality menu always lists every locality, and a change of Read leaves the choice alone.
describe('a first read', () => {
  test('Start asks once more; another choice takes the question back', () => {
    expect(card).toContain('onClick={() => question ? setAsking(true) : start()}');
    expect(card).toContain("const choose = (change: () => void) => { change(); setAsking(false); setNote(''); setActionError(null); };");
  });
});

describe('the Locality menu', () => {
  test('lists every locality, All last, whatever is to be read', () => {
    expect(card).toContain('const options = byName(localities);');
    expect(card.indexOf('{options.map(l => <option')).toBeLessThan(card.indexOf('>All localities</option>'));
  });
  test('Read changes only what to read', () => {
    expect(card).toContain('choose(() => setWhat(v))');
  });
  test("one that can't be read: selectable, Start off, and why", () => {
    expect(card).toContain(': !canAsk(one, what) ? NOT_OPEN_TEXT');
  });
  // Most are closed at first, so a number; the other skipped lines give names (coordinator 2026-12-18).
  test('All says how many are not open for reading, or not read, yet', () => {
    expect(card).toContain('`Skipped, not read yet: ${all.notReadYet.length}.`');
    expect(card).toContain('`Skipped, not open for reading yet: ${all.notOpen.length}.`');
  });
});
