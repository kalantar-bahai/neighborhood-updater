import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { SrpFailedCheck } from '@/lib/clusterNotebook';
import SrpFailedChecksCard from './SrpFailedChecksCard';

const person = { id: 'p1', firstName: 'Ana', familyName: 'Sample', middleNames: null, nickname: null, place: null, placeSync: null, inSrp: true };
const f: SrpFailedCheck = { person, failedAt: '2026-12-30T10:00:00Z', reason: "SRP didn't answer", errorKind: 'TIMEOUT', errorDetail: 'read timed out', retryAfter: null };
const html = (list: SrpFailedCheck[] | null, error = '') => renderToStaticMarkup(<SrpFailedChecksCard cluster="North" list={list} error={error} onReload={() => {}} />);
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe("People we couldn't read from SRP (#684, Q310)", () => {
  test('nothing at all when there are none, or before they are known', () => expect([html([]), html(null)]).toEqual(['', '']));
  test('counts people, closed at first', () => {
    expect(html([f])).toContain('People we couldn&#x27;t read from SRP (1)');
    expect(html([f])).not.toContain('Ana Sample');
  });
  test('a failed read shows the card', () => expect(html(null, "Couldn't load this list")).toContain('People we couldn'));
  test('Try again asks for the check once (the same client as the person page), then only reads until it ends', () => {
    const s = src('./SrpFailedChecksCard.tsx');
    expect(s).toContain('const srp = activityClient.srpActivities!;');
    expect(s).toContain('await srp.check(id)');
    expect(s).toContain('await srp.read(id)');
    expect(s.match(/srp\.check\(/g)).toHaveLength(1);
    // The row stays, as waiting, until the check ends; the list is read again before it is dropped.
    expect(s).toContain('withWaiting(list, waiting)');
    expect(s).toContain('void Promise.resolve(onReload()).then(() => drop(id))');
  });
  test('waiting rows are kept by cluster across a reload, and their checks read on (never asked again)', () => {
    const s = src('./SrpFailedChecksCard.tsx');
    expect(s).toContain('useState<Record<string, SrpFailedCheck>>(() => waitingFrom(stored(), cluster, new Date()))');
    expect(s).toContain('save(keepWaiting(stored(), cluster, next, new Date()))');
    expect(s).toContain('for (const id of resumed.current) poll(id);');
  });
  test('the same rows as the other Admin lists: name, a muted line, the details behind ▶', () => {
    const s = src('./SrpFailedChecksCard.tsx');
    expect(s).toContain("padding: '8px 0'");
    expect(s).toContain('<summary');
    expect(s).toContain('detailLines(r.check)');
  });
  test('straight after "Left out of SRP reads", for Administrators and CSOs, read at the start', () => {
    const s = src('./ClusterCards.tsx');
    expect(s).toMatch(/<SrpLeftOutCard [^\n]*\/>\n {6}<SrpFailedChecksCard cluster=\{cluster\} list=\{failedChecks\.list\} error=\{failedChecks\.loadError\} onReload=\{failedChecks\.reload\} \/>/);
    expect(s).toMatch(/useClusterList<SrpFailedCheck>\(`\/api\/admin\/srp-failed-checks\?cluster=\$\{encodeURIComponent\(cluster\)\}`, 'people', "Couldn't load this list"\);/);
  });
});
