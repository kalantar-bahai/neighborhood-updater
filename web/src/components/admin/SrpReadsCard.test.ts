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
  test("one that can't be read: selectable, its button off, and why", () => {
    expect(card).toContain(': !canAsk(one, what) ? NOT_OPEN_TEXT');
  });
  // #561: what a read of all localities skips is cluster-notebook's plan, in skipLines' words (those not open for
  // reading as a number: most are closed at first); a count of all is the app's own.
  test('All takes its skipped lines from the plan, and a count from countAll', () => {
    expect(card).toContain(': planned?.skipped ?? []');
    expect(card).toContain("!one && what === 'COUNT' ? countAll(localities) : null");
    expect(card).not.toContain('allLocalities');
  });
});

// #480 (owner 2026-12-19): the two actions can't be taken for each other.
describe('the two actions', () => {
  test("the menus' button says what it will do", () => {
    expect(card).toContain("{busy === START ? 'Asking…' : askText(one ? one.locality : null, what)}");
  });
  test('Update cluster and locality details: below a divider, after that button and before Recent requests, with its error', () => {
    const at = ['askText(one', '{errorFor(START)}', "borderTop: '1px solid #e2e8f0'", 'Update cluster and locality details', '{errorFor(CLUSTER)}', '>Recent requests<'].map(t => card.indexOf(t));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((x, y) => x - y));
  });
  test('one tap, off while one is open; there for a cluster with no localities too', () => {
    expect(card).toContain("onClick={() => void act(CLUSTER, { action: 'cluster' })}");
    expect(card).toContain("disabled={busy !== '' || clusterOpen}");
    expect(card).not.toContain('pick === undefined');
  });
  test('the list is read again while any request is open, so new localities show without a reload', () => {
    expect(card).toContain('requests.some(r => isOpen(r.status))');
  });
});

// #481: one tap, as nothing has started and it can be asked for again.
test('Cancel on a waiting request asks no question and says which request', () => {
  expect(card).toContain("onClick={() => void act(q.id, { action: 'cancel', id: q.id })}");
  expect(card).toContain('aria-label={`Cancel: ${[q.locality, q.what].filter(Boolean).join(\' · \')}`}');
});
