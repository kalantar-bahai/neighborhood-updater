import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { SrpUnreadablePerson } from '@/lib/clusterNotebook';
import SrpUnreadableCard from './SrpUnreadableCard';

const person = { id: 'p1', firstName: 'Ana', familyName: 'Sample', middleNames: null, nickname: null, place: null, placeSync: null, inSrp: true };
const p: SrpUnreadablePerson = { person, checkedAt: null, records: [{ section: 'ACTIVITY_HISTORY', listName: null, reason: 'unknown value', studyItem: 'Grade 3' }] };
const html = (list: SrpUnreadablePerson[] | null, error = '') => renderToStaticMarkup(<SrpUnreadableCard list={list} error={error} onReload={() => {}} />);

describe("SRP records that couldn't be read (#613)", () => {
  test('nothing at all when there are none, or before they are known', () => expect([html([]), html(null)]).toEqual(['', '']));
  test('counts people, closed at first', () => {
    expect(html([p])).toContain('SRP records that couldn&#x27;t be read (1)');
    expect(html([p])).not.toContain('Ana Sample');
  });
  test('a failed read shows the card', () => expect(html(null, "Couldn't load this list")).toContain('SRP records that couldn'));
  test('next to Possible duplicates, for Administrators and CSOs, read at the start', () => {
    const s = readFileSync(new URL('./ClusterCards.tsx', import.meta.url), 'utf8');
    expect(s).toContain('<PossibleDuplicatesCard list={duplicates.list} error={duplicates.loadError} onReload={() => void duplicates.reload()} />}\n      <SrpUnreadableCard list={unreadable.list}');
    expect(s).toMatch(/useClusterList<SrpUnreadablePerson>\(`\/api\/admin\/srp-unreadable\?cluster=\$\{encodeURIComponent\(cluster\)\}`, 'people', "Couldn't load this list"\);/);
  });
});
