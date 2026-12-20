import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { PossibleDuplicate } from '@/lib/clusterNotebook';
import PossibleDuplicatesCard from './PossibleDuplicatesCard';

const person = (id: string, inSrp: boolean) => ({ id, firstName: 'Ana', familyName: 'Sample', middleNames: null, nickname: null, place: null, placeSync: null, inSrp });
const pair: PossibleDuplicate = { here: person('h1', false), inSrp: person('s1', true), sameBirthdate: true, addedAt: null };
const html = (list: PossibleDuplicate[] | null, error = '') => renderToStaticMarkup(<PossibleDuplicatesCard list={list} error={error} onReload={() => {}} />);

describe('Possible duplicates (#498)', () => {
  test('nothing at all when there are none, or before they are known', () => {
    expect([html([]), html(null)]).toEqual(['', '']);
  });
  test('counts pairs, closed at first', () => {
    expect(html([pair])).toContain('Possible duplicates (1)');
    expect(html([pair])).not.toContain('Ana Sample');
  });
  test('a failed read shows the card', () => expect(html(null, "Couldn't load this list")).toContain('Possible duplicates'));
  test('keeps the one from SRP and removes the one added here', () => {
    expect(readFileSync(new URL('./PossibleDuplicatesCard.tsx', import.meta.url), 'utf8')).toContain('mergePairUrl(d.inSrp.id, d.here.id)');
  });
  test('only for Administrators, its read too', () => {
    const s = readFileSync(new URL('./ClusterCards.tsx', import.meta.url), 'utf8');
    expect(s).toContain('{isAdministrator && <PossibleDuplicatesCard');
    expect(s).toMatch(/possible-duplicates\?cluster=.*isAdministrator\)/);
  });
});
