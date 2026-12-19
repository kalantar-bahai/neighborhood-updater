import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

const card = readFileSync(join(__dirname, 'SrpReadsCard.tsx'), 'utf8');

// Owner 2026-12-18: the Locality menu always lists every locality, and a change of Read leaves the choice alone.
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
  test('All says how many are not open for reading yet', () => {
    expect(card).toContain('`Skipped, not open for reading yet: ${all.notOpen.length}.`');
  });
});

// Owner 2026-12-18: Read cluster, beside the Locality menu.
describe('Read cluster', () => {
  test('one tap, off while a cluster read is open; there for a cluster with no localities too', () => {
    expect(card).toContain("onClick={() => void act(CLUSTER, { action: 'cluster' })}");
    expect(card).toContain("disabled={busy !== '' || clusterOpen}");
    expect(card).toContain('{reads && pick === undefined && readCluster}');
  });
  test('the list is read again while any request is open, so new localities show without a reload', () => {
    expect(card).toContain('requests.some(r => isOpen(r.status))');
  });
});
