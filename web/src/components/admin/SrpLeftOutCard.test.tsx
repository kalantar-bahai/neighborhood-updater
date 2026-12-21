import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { SrpLeftOut } from '@/lib/clusterNotebook';
import SrpLeftOutCard from './SrpLeftOutCard';

const rec: SrpLeftOut = { id: 'r1', locality: 'Maple Grove', kind: 'PERSON', name: 'Max Example', neighbourhood: 'Birch Row', startDate: null, code: 'c', reason: 'Why.', srpMessage: null, possibleDuplicate: null, alike: 1 };
const html = (over: object = {}) => renderToStaticMarkup(
  <SrpLeftOutCard list={[rec]} error="" onRetry={() => {}} open onToggle={() => {}} openAt={[]} onToggleLocality={() => {}} {...over} />);

// #488 (owner's Q226: Administrators and CSOs).
describe('Left out of SRP reads', () => {
  test('nothing at all when none are left out, or before they are known', () => {
    expect(html({ list: [] })).toBe('');
    expect(html({ list: null })).toBe('');
  });
  test('counts first; names only once the locality is opened', () => {
    expect(html()).toContain('Left out of SRP reads (1)');
    expect(html()).toContain('Maple Grove (1)');
    expect(html()).not.toContain('Max Example');
    expect(html({ openAt: ['Maple Grove'] })).toContain('Max Example · Birch Row');
  });
  // #545 (a made-up message): our reason, then SRP's words as theirs, then the code small.
  test("our reason, SRP's own words, then the code", () => {
    const h = html({ openAt: ['Maple Grove'], list: [{ ...rec, code: 'O067', srpMessage: 'Record incomplete.' }] });
    expect(h.indexOf('Why.')).toBeLessThan(h.indexOf('SRP: <q'));
    expect(h).toContain('<q style="font-style:italic">Record incomplete.</q>');
    expect(h.indexOf('Record incomplete.')).toBeLessThan(h.indexOf('>O067<'));
    expect(html({ openAt: ['Maple Grove'] })).not.toContain('SRP: ');
  });
  test('a failed read says so', () => {
    expect(html({ list: null, error: "Couldn't load this list" })).toContain('Try again');
  });
  test('the same card for both; the SRP reads card is for Administrators only', () => {
    const s = readFileSync(new URL('./ClusterCards.tsx', import.meta.url), 'utf8');
    expect(s).toContain('{isAdministrator && <SrpReadsCard');
    expect(s).toMatch(/\n      <SrpLeftOutCard /);
  });
});
