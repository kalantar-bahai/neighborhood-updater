import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActRow, GroupActivitiesTable, TotalRow } from './activityRows';
import type { ActivityCounts } from '@/lib/clusterNotebook';

const none: ActivityCounts = { number: null, participants: null, participantsFof: null, waiting: false };
const row = (vals: { act: string; part: string; fof: string; isOverridden?: boolean; waiting?: boolean }, highlightOverrides = true) =>
  renderToStaticMarkup(<table><tbody><ActRow label="Study Circles" userVals={vals} onChange={() => {}} onBlur={() => {}} highlightOverrides={highlightOverrides} /></tbody></table>);
const table = (sc: typeof none) => renderToStaticMarkup(
  <GroupActivitiesTable totals={{ devotionalGathering: none, childrensClasses: none, juniorYouthGroups: none, studyCircles: sc }} />);

// #563 (owner 2026-12-23): amber means "doesn't match SRP", typed by hand or waiting for SRP.
describe('activities rows (#563)', () => {
  test('a row from SRP is plain', () => {
    expect(row({ act: '2', part: '9', fof: '3' })).not.toContain('overridden');
  });
  test('a typed row and a waiting row are both amber', () => {
    expect(row({ act: '5', part: '12', fof: '4', isOverridden: true })).toContain('overridden');
    expect(row({ act: '3', part: '13', fof: '3', waiting: true })).toContain('overridden');
  });
  test('a waiting row is amber even where typed numbers are not marked (devotionals)', () => {
    expect(row({ act: '1', part: '1', fof: '', isOverridden: true }, false)).not.toContain('overridden');
    expect(row({ act: '1', part: '1', fof: '', waiting: true }, false)).toContain('overridden');
  });
  test('the group or place table marks a waiting row amber, counts it in the totals, and says what amber means', () => {
    const html = table({ number: 3, participants: 13, participantsFof: 3, waiting: true });
    expect(html).toMatch(/class="plain overridden"[^>]*value="3"/);
    expect(html).toContain('Amber: doesn&#x27;t match SRP.');
    expect(html.match(/value="13"/g)?.length).toBe(3); // the row, Total Educational Activities, Total Activities
  });
  test("the group or place table's total rows are amber when they include a waiting row", () => {
    const html = table({ number: 3, participants: 13, participantsFof: 3, waiting: true });
    expect(html.match(/class="plain overridden"[^>]*value="13"/g)?.length).toBe(3);
  });
  test("the nucleus grid's total row is amber when it includes a waiting row", () => {
    const total = (waiting: boolean) => renderToStaticMarkup(<table><tbody><TotalRow label="Total Educational Activities" totals={{ act: 3, part: 13, fof: 3, waiting }} /></tbody></table>);
    expect(total(true)).toContain('overridden');
    expect(total(false)).not.toContain('overridden');
  });
  test('with nothing waiting the table has no amber and no note', () => {
    const html = table({ number: 2, participants: 9, participantsFof: 3, waiting: false });
    expect(html).not.toContain('overridden');
    expect(html).not.toContain('Amber');
  });
});
