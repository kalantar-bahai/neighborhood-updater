import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { SrpDataWarning } from '@/lib/clusterNotebook';
import SrpDataWarningsCard from './SrpDataWarningsCard';

const person = { id: 'p1', firstName: 'Ana', familyName: 'Sample', middleNames: null, nickname: null, place: null, placeSync: null, inSrp: true };
const w: SrpDataWarning = { person, code: 'book_dated_not_completed', where: 'Book 1', message: 'has a date, not marked completed', firstSeen: '2026-12-30T10:00:00Z', lastSeen: '2026-12-31T09:00:00Z' };
const html = (list: SrpDataWarning[] | null, error = '') => renderToStaticMarkup(<SrpDataWarningsCard list={list} error={error} onReload={() => {}} />);
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('SRP data to check (#684 list 2, Q310)', () => {
  test('nothing at all when there is none, or before it is known', () => expect([html([]), html(null)]).toEqual(['', '']));
  test('counts people, closed at first', () => {
    expect(html([w, { ...w, where: 'Book 2' }])).toContain('SRP data to check (1)');
    expect(html([w])).not.toContain('Ana Sample');
  });
  test('a failed read shows the card', () => expect(html(null, "Couldn't load this list")).toContain('SRP data to check'));
  test('the same rows as the other SRP lists: the name opens the person, a muted line each', () => {
    const s = src('./SrpDataWarningsCard.tsx');
    expect(s).toContain("padding: '8px 0'");
    expect(s).toContain('<PersonPopup');
    expect(s).toContain('r.warnings.map(');
    expect(s).toContain('warningLine(x)');
  });
  test('straight after "People we couldn\'t read from SRP", same audience, read at the start', () => {
    const s = src('./ClusterCards.tsx');
    expect(s).toMatch(/<SrpFailedChecksCard [^\n]*\/>\n {6}<SrpDataWarningsCard list=\{dataWarnings\.list\} error=\{dataWarnings\.loadError\} onReload=\{dataWarnings\.reload\} \/>/);
    expect(s).toMatch(/useClusterList<SrpDataWarning>\(`\/api\/admin\/srp-data-warnings\?cluster=\$\{encodeURIComponent\(cluster\)\}`, 'warnings', "Couldn't load this list"\);/);
  });
});
