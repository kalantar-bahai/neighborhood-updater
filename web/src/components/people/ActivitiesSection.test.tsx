import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Participation } from '@/lib/clusterNotebook';
import { ActivitiesSection } from './ActivitiesSection';
import ActivityUiRoot from '../ActivityUi';

// #367 (owner): the People card and the person popup show the same section: titled ACTIVITIES, with a twisty, and
// closed each time a person is opened. The section owns its open state, so neither place can differ.
const entry: Participation = {
  activityId: 'a1', activityType: 'cc', heldAt: 'Maple Court', role: 'PARTICIPANT', studyItem: 'Grade 1', studyItemTitle: 'Grade 1',
  startDate: '2026-01-10', endDate: null, completed: false, current: true, studyItemShortName: 'G1', personCompleted: null,
  localityName: 'Testville', rostersReadAt: '2026-12-01T10:00:00Z',
};
const html = renderToStaticMarkup(<ActivityUiRoot><ActivitiesSection individualId="p1" name="Ada Example" inSrp participation={[entry]} /></ActivityUiRoot>);

describe('ActivitiesSection', () => {
  // Owner (2026-12-12): one line, the whole line the twisty: "▶ ACTIVITIES (1 current)"; the read dates go inside.
  test('closed, it is one line: the twisty with the title and the summary, nothing else', () => {
    const button = html.match(/<button[^>]*class="pd-section-label"[^>]*>(.*?)<\/button>/);
    expect(button?.[0]).toContain('aria-expanded="false"');
    expect(button?.[1]).toMatch(/^<span aria-hidden="true">▶<\/span>Activities<span style="[^"]*text-transform:none[^"]*">\(1 current\)<\/span>$/);
    expect(html).not.toContain('as of');
  });
  test('with no activities: "Activities (none)", and the longer wording only inside', () => {
    const none = renderToStaticMarkup(<ActivityUiRoot><ActivitiesSection individualId="p1" name="Ada Example" inSrp participation={[]} /></ActivityUiRoot>);
    expect(none).toContain('(none)</span>');
    expect(none).not.toContain('None in the activity lists read here');
  });
  test('starts closed: a twisty with aria-expanded false, and no chips, Full list or SRP yet', () => {
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('▶');
    expect(html).not.toContain('Full list');
    expect(html).not.toContain('Also in SRP');
    expect(html).not.toContain('aria-pressed');
  });
  test('rendered once, by the shared PersonView (#373), keyed by the person; no screen holds its open state', () => {
    const view = readFileSync(new URL('../PersonView.tsx', import.meta.url), 'utf8');
    expect(view).toMatch(/<ActivitiesSection key=\{/);
    for (const file of ['../PeopleCard.tsx', '../PersonPopup.tsx', '../admin/RolesCard.tsx']) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(src, file).not.toMatch(/<ActivitiesSection|activitiesOpen|setCourseOpen/);
    }
  });
});

// #33 (owner's Q287): one list. The check is asked once, the first time the section opens; its line replaces "Also in
// SRP", and its finds join the Full list.
test('the check is the section\'s, enabled by opening it; no Also in SRP', () => {
  const src = readFileSync(new URL('./ActivitiesSection.tsx', import.meta.url), 'utf8');
  expect(src).toContain('usePersonCheck(individualId, inSrp, activitiesOpen)');
  expect(src).toContain('<HistoryStatus check={check} />');
  expect(src).not.toContain('Also in SRP');
});

// #611: errorDetail as one grey line under the status, in the section and the Full list.
test('the detail line sits under the status line, in both places', () => {
  expect(readFileSync(new URL('./ActivitiesSection.tsx', import.meta.url), 'utf8')).toContain('<HistoryStatus check={check} />}\n      {activitiesOpen && <CheckDetail check={check} />}');
  expect(readFileSync(new URL('./FullListDialog.tsx', import.meta.url), 'utf8')).toContain('check={check} />\n        <CheckDetail check={check} />');
});
