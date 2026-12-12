import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Participation } from '@/lib/clusterNotebook';
import { ActivitiesSection } from './ActivitiesSection';

// #367 (owner): the People card and the person popup show the same section: titled ACTIVITIES, with a twisty, and
// closed each time a person is opened. The section owns its open state, so neither place can differ.
const entry: Participation = {
  activityId: 'a1', activityType: 'cc', heldAt: 'Maple Court', role: 'PARTICIPANT', studyItem: 'Grade 1', studyItemTitle: 'Grade 1',
  startDate: '2026-01-10', endDate: null, completed: false, current: true, studyItemShortName: 'G1', personCompleted: null,
  localityName: 'Testville', rostersReadAt: '2026-12-01T10:00:00Z',
};
const html = renderToStaticMarkup(<ActivitiesSection individualId="p1" name="Ada Example" inSrp participation={[entry]} />);

describe('ActivitiesSection', () => {
  test('is titled Activities, in the section label shown in capitals', () => {
    expect(html).toContain('<div class="pd-section-label">Activities</div>');
  });
  test('starts closed: a twisty with aria-expanded false, and no chips, Full list or SRP yet', () => {
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('▶');
    expect(html).not.toContain('Full list');
    expect(html).not.toContain('Also in SRP');
    expect(html).not.toContain('aria-pressed');
  });
  test('both places render this one section, keyed by the person, with no open state of their own', () => {
    for (const file of ['../PeopleCard.tsx', '../PersonPopup.tsx']) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(src, file).toMatch(/<ActivitiesSection key=\{/);
      expect(src, file).not.toMatch(/activitiesOpen|setCourseOpen/);
    }
  });
});
